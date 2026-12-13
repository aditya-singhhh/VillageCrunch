const nodemailer = require('nodemailer');

// Create email transporter
const createTransporter = () => {
  // For Gmail (most common)
  if (process.env.EMAIL_SERVICE === 'gmail') {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_APP_PASSWORD, // App password, not regular password
      },
    });
  }

  // For other email providers (like Outlook, Yahoo, etc.)
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT || 587,
    secure: process.env.SMTP_PORT === '465', // true for 465, false for other ports
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD,
    },
  });
};

// Send password reset email
const sendPasswordResetEmail = async (email, resetToken, userName) => {
  if (!email || /@phone\.villagecrunch\.in$/i.test(email)) return { success: false, skipped: true };
  try {
    const transporter = createTransporter();

    const resetUrl = `${process.env.FRONTEND_URL}/reset-password/${resetToken}`;

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Password Reset - VillageCrunch</title>
          <style>
            body {
              font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
              line-height: 1.6;
              margin: 0;
              padding: 0;
              background-color: #f5f5f5;
            }
            .container {
              max-width: 600px;
              margin: 0 auto;
              background-color: #ffffff;
              padding: 0;
              border-radius: 10px;
              box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
              overflow: hidden;
            }
            .header {
              background: linear-gradient(135deg, #D4AF37, #F4E4BC);
              padding: 30px;
              text-align: center;
              color: #8B4513;
            }
            .header h1 {
              margin: 0;
              font-size: 28px;
              font-weight: bold;
            }
            .content {
              padding: 40px 30px;
            }
            .content h2 {
              color: #333;
              margin-top: 0;
              font-size: 24px;
            }
            .content p {
              color: #666;
              margin-bottom: 20px;
              font-size: 16px;
            }
            .reset-button {
              display: inline-block;
              background-color: #8B4513;
              color: white;
              padding: 15px 30px;
              text-decoration: none;
              border-radius: 8px;
              font-weight: bold;
              font-size: 16px;
              margin: 20px 0;
              transition: background-color 0.3s;
            }
            .reset-button:hover {
              background-color: #A0522D;
            }
            .security-note {
              background-color: #f8f9fa;
              border-left: 4px solid #D4AF37;
              padding: 15px;
              margin: 25px 0;
              border-radius: 4px;
            }
            .footer {
              background-color: #f8f9fa;
              padding: 20px 30px;
              text-align: center;
              color: #666;
              font-size: 14px;
              border-top: 1px solid #e9ecef;
            }
            .footer a {
              color: #D4AF37;
              text-decoration: none;
            }
            .backup-url {
              background-color: #f8f9fa;
              padding: 10px;
              border-radius: 4px;
              font-family: monospace;
              font-size: 12px;
              word-break: break-all;
              margin-top: 15px;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>🥜 VillageCrunch</h1>
              <p style="margin: 10px 0 0 0; font-size: 16px;">Premium Indian Dry Fruits & Snacks</p>
            </div>
            
            <div class="content">
              <h2>Password Reset Request</h2>
              
              <p>Hello ${userName || 'there'},</p>
              
              <p>We received a request to reset your password for your VillageCrunch account. If you didn't make this request, you can safely ignore this email.</p>
              
              <p>To reset your password, click the button below:</p>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="${resetUrl}" class="reset-button">Reset My Password</a>
              </div>
              
              <div class="security-note">
                <p style="margin: 0; font-weight: bold; color: #8B4513;">🔒 Security Notice:</p>
                <p style="margin: 5px 0 0 0;">This link will expire in 10 minutes for your security. If you need a new link, please request another password reset.</p>
              </div>
              
              <p>If the button above doesn't work, you can copy and paste the following link into your browser:</p>
              
              <div class="backup-url">
                ${resetUrl}
              </div>
              
              <p style="margin-top: 30px;">If you have any questions or need help, please contact our support team.</p>
              
              <p>Best regards,<br>The VillageCrunch Team</p>
            </div>
            
            <div class="footer">
              <p>© 2025 VillageCrunch. All rights reserved.</p>
              <p>Made with ❤️ in Bihar | <a href="${process.env.FRONTEND_URL}">Visit our website</a></p>
              <p style="font-size: 12px; color: #999; margin-top: 15px;">
                If you didn't request this password reset, please ignore this email or contact support if you have concerns.
              </p>
            </div>
          </div>
        </body>
      </html>
    `;

    const textContent = `
      Password Reset Request - VillageCrunch
      
      Hello ${userName || 'there'},
      
      We received a request to reset your password for your VillageCrunch account.
      
      To reset your password, visit this link: ${resetUrl}
      
      This link will expire in 10 minutes for your security.
      
      If you didn't request this password reset, please ignore this email.
      
      Best regards,
      The VillageCrunch Team
      
      © 2025 VillageCrunch. All rights reserved.
    `;

    const mailOptions = {
      from: {
        name: 'VillageCrunch',
        address: process.env.EMAIL_USER
      },
      to: email,
      subject: 'Reset Your VillageCrunch Password',
      text: textContent,
      html: htmlContent,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Password reset email sent successfully:', info.messageId);
    return { success: true, messageId: info.messageId };

  } catch (error) {
    console.error('Error sending password reset email:', error);
    throw new Error('Failed to send password reset email');
  }
};

// Send order confirmation email (bonus feature)
const sendOrderConfirmationEmail = async (email, orderData) => {
  // Customers who signed up with phone OTP have a placeholder address; nothing to send
  if (!email || /@phone\.villagecrunch\.in$/i.test(email)) return { success: false, skipped: true };
  if (!process.env.EMAIL_USER) return { success: false, skipped: true };
  try {
    const transporter = createTransporter();
    const msg = require('../services/orderEmails').confirmationEmail(orderData);
    const info = await transporter.sendMail({
      from: { name: 'VillageCrunch', address: process.env.EMAIL_USER },
      replyTo: process.env.EMAIL_USER,
      to: email,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
    });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending order confirmation email:', error);
    throw new Error('Failed to send order confirmation email');
  }
};

// Send order notification to admin
const sendAdminOrderNotification = async (orderData, userData) => {
  try {
    if (!process.env.EMAIL_USER) return { success: false, skipped: true };
    const transporter = createTransporter();
    const mails = require('../services/orderEmails');
    const msg = mails.teamNewOrder(orderData, userData || {});
    const info = await transporter.sendMail({
      from: { name: 'VillageCrunch Orders', address: process.env.EMAIL_USER },
      to: await mails.teamRecipients(),
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
    });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending admin notification email:', error);
    // Don't fail the order
    return { success: false, error: error.message };
  }
};

module.exports = {
  createTransporter,
  sendPasswordResetEmail,
  sendOrderConfirmationEmail,
  sendAdminOrderNotification,
};