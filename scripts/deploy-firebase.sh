#!/usr/bin/env bash
# Deploy VillageCrunch: Cloud Run (API) -> Firebase Hosting (frontend + routing) -> Firestore rules.
#
#   PROJECT_ID=my-proj ./scripts/deploy-firebase.sh            # everything
#   PROJECT_ID=my-proj ./scripts/deploy-firebase.sh backend    # Cloud Run only
#   PROJECT_ID=my-proj ./scripts/deploy-firebase.sh hosting    # Hosting only
#
# One-time setup (secrets, bucket, service account, TTL policy) is in docs/FIREBASE_DEPLOYMENT.md.
set -euo pipefail

: "${PROJECT_ID:?Set PROJECT_ID to your Firebase/GCP project id}"
REGION="${REGION:-asia-south1}"
SERVICE="${SERVICE:-villagecrunch}"
BUCKET="${UPLOADS_BUCKET:-${PROJECT_ID}-villagecrunch-uploads}"
RUNTIME_SA="${RUNTIME_SA:-villagecrunch-run@${PROJECT_ID}.iam.gserviceaccount.com}"
SITE_URL="${SITE_URL:-https://${PROJECT_ID}.web.app}"
TARGET="${1:-all}"
cd "$(dirname "$0")/.."

deploy_backend() {
  echo "==> Deploying Cloud Run service ${SERVICE} (${REGION})"
  # Order / contact emails go out from hello@villagecrunch.in once its password is in Secret Manager
  local EMAIL_ENV="" EMAIL_SECRET=""
  if gcloud secrets describe vc-smtp-password --project "$PROJECT_ID" >/dev/null 2>&1; then
    EMAIL_ENV=",EMAIL_SERVICE=smtp,SMTP_HOST=mail.spacemail.com,SMTP_PORT=465,EMAIL_USER=hello@villagecrunch.in,ADMIN_EMAIL=hello@villagecrunch.in"
    EMAIL_SECRET=",EMAIL_PASSWORD=vc-smtp-password:latest"
  fi
  gcloud run deploy "$SERVICE" --quiet \
    --project "$PROJECT_ID" --region "$REGION" \
    --source . \
    --execution-environment gen2 \
    --service-account "$RUNTIME_SA" \
    --allow-unauthenticated \
    --port 8080 \
    --min-instances 1 --max-instances 5 --cpu-boost \
    --cpu 1 --memory 512Mi --timeout 60 \
    --add-volume "name=uploads,type=cloud-storage,bucket=${BUCKET}" \
    --add-volume-mount "volume=uploads,mount-path=/data/uploads" \
    --set-env-vars "NODE_ENV=production,FIREBASE_PROJECT_ID=${PROJECT_ID},FRONTEND_URL=${SITE_URL},UPLOAD_DIR=/data/uploads,TRUST_PROXY=${TRUST_PROXY:-2},ONLINE_PAYMENTS=${ONLINE_PAYMENTS:-off}${EMAIL_ENV}" \
    --set-secrets "JWT_SECRET=vc-jwt-secret:latest,RAZORPAY_KEY_ID=vc-razorpay-key-id:latest,RAZORPAY_KEY_SECRET=vc-razorpay-key-secret:latest${EMAIL_SECRET}"
}

# Pull Delhivery tracking every 20 minutes (Cloud Scheduler; GitHub's own schedule is too irregular).
# Non-fatal: if the scheduler can't be set up the hourly GitHub workflow still runs.
schedule_sync() {
  local uri="${SITE_URL}/api/orders/delhivery/sync-tick"
  gcloud services enable cloudscheduler.googleapis.com --project "$PROJECT_ID" >/dev/null 2>&1 || true
  if gcloud scheduler jobs describe vc-delhivery-sync --project "$PROJECT_ID" --location "$REGION" >/dev/null 2>&1; then
    gcloud scheduler jobs update http vc-delhivery-sync --project "$PROJECT_ID" --location "$REGION" \
      --schedule "*/20 * * * *" --time-zone "Asia/Kolkata" --uri "$uri" --http-method POST --attempt-deadline 60s >/dev/null 2>&1 \
      && echo "==> Tracking sync schedule updated" || echo "::warning title=Tracking sync::could not update the Cloud Scheduler job"
  else
    gcloud scheduler jobs create http vc-delhivery-sync --project "$PROJECT_ID" --location "$REGION" \
      --schedule "*/20 * * * *" --time-zone "Asia/Kolkata" --uri "$uri" --http-method POST --attempt-deadline 60s >/dev/null 2>&1 \
      && echo "==> Tracking sync scheduled every 20 minutes" || echo "::warning title=Tracking sync::could not create the Cloud Scheduler job (needs the Cloud Scheduler Admin role); the hourly GitHub workflow still runs"
  fi
}

# 9 PM IST daily summary email to the team (Cloud Scheduler, free tier). Non-fatal.
schedule_summary() {
  local uri="${SITE_URL}/api/orders/daily-summary-tick" verb=create
  gcloud scheduler jobs describe vc-daily-summary --project "$PROJECT_ID" --location "$REGION" >/dev/null 2>&1 && verb=update
  gcloud scheduler jobs $verb http vc-daily-summary --project "$PROJECT_ID" --location "$REGION" \
    --schedule "0 21 * * *" --time-zone "Asia/Kolkata" --uri "$uri" --http-method POST --attempt-deadline 60s >/dev/null 2>&1 \
    && echo "==> Daily summary scheduled for 9 PM" || echo "::warning title=Daily summary::could not set up the 9 PM Cloud Scheduler job"
}

deploy_hosting() {
  echo "==> Building frontend"
  (cd backend/frontend && npm ci && VITE_API_URL=/api npm run build)
  echo "==> Deploying Firebase Hosting + Firestore rules"
  npx --yes firebase-tools@13 deploy --project "$PROJECT_ID" --only hosting,firestore
}

case "$TARGET" in
  backend) deploy_backend; schedule_sync; schedule_summary ;;
  hosting) deploy_hosting ;;
  all) deploy_backend; schedule_sync; schedule_summary; deploy_hosting ;;
  *) echo "Unknown target: $TARGET (use all|backend|hosting)"; exit 1 ;;
esac
echo "Done -> ${SITE_URL}"
