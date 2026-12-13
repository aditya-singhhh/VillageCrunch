#!/usr/bin/env bash
# Copy the SMTP_PASSWORD GitHub secret (password of hello@villagecrunch.in) into Secret Manager
# as vc-smtp-password (new version only when changed). Never fails the workflow.
set -uo pipefail
: "${PROJECT_ID:?}"
RUNTIME_SA="${RUNTIME_SA:-villagecrunch-run@${PROJECT_ID}.iam.gserviceaccount.com}"
say() { echo "::$1 title=Email::$(echo "$2" | tr '\n' ' ' | cut -c1-500)"; }
if [ -z "${SMTP_PASSWORD:-}" ]; then
  say warning "SMTP_PASSWORD GitHub secret not found - order and contact emails stay off"; exit 0
fi
name=vc-smtp-password
if ! gcloud secrets describe "$name" --project "$PROJECT_ID" >/dev/null 2>&1; then
  out=$(printf '%s' "$SMTP_PASSWORD" | gcloud secrets create "$name" --data-file=- --project "$PROJECT_ID" 2>&1) || { say error "could not create $name: $out"; exit 0; }
  gcloud secrets add-iam-policy-binding "$name" --project "$PROJECT_ID" --member="serviceAccount:$RUNTIME_SA" --role=roles/secretmanager.secretAccessor >/dev/null 2>&1 || say warning "could not grant $RUNTIME_SA access to $name"
  say notice "email password stored"; exit 0
fi
cur=$(gcloud secrets versions access latest --secret "$name" --project "$PROJECT_ID" 2>/dev/null) || cur=""
if [ "$cur" != "$SMTP_PASSWORD" ]; then
  out=$(printf '%s' "$SMTP_PASSWORD" | gcloud secrets versions add "$name" --data-file=- --project "$PROJECT_ID" 2>&1) || { say error "could not update $name: $out"; exit 0; }
  say notice "email password updated"
else
  say notice "email password in place"
fi
