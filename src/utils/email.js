// EmailJS integration helper
// Add your EmailJS user ID, service ID, and template ID below
import emailjs from 'emailjs-com';

// EmailJS configuration
const SERVICE_ID = 'service_6bswnv8';
const TEMPLATE_ID = 'template_xdahdd8';
const USER_ID = 'a8_hcbsJ06oPYRp5F'; // Public Key from your dashboard

// New Auto-Reply-registered template
const AUTO_REPLY_TEMPLATE_ID = 'template_b7zcbv3';
const PUBLIC_KEY = '9tsvXvMFPmJw8Mkks';
const PRIVATE_KEY = '8ezV3pV4sP2SsWS3t7tEO';

export function sendPaymentEmail({ toEmail, toName, amount, receipt_id, date }) {
  return emailjs.send(
    SERVICE_ID,
    TEMPLATE_ID,
    {
      to_email: toEmail,
      to_name: toName,
      amount: amount,
      receipt_id: receipt_id,
      date: date,
    },
    USER_ID
  );
}

// Send Auto-Reply-registered email to user
export function sendAutoReplyEmail({ toEmail, toName, message, subject }) {
  // Initialize EmailJS if not already done
  emailjs.init(PUBLIC_KEY);
  
  // Common template variable names in EmailJS
  // Try multiple possible field names to ensure compatibility
  return emailjs.send(
    SERVICE_ID,
    AUTO_REPLY_TEMPLATE_ID,
    {
      // Try all possible recipient field names
      to_email: toEmail,
      email: toEmail,
      user_email: toEmail,
      recipient_email: toEmail,
      
      // Try all possible name field names
      to_name: toName,
      name: toName,
      user_name: toName,
      recipient_name: toName,
      
      // Additional fields
      from_name: 'Deo Gratias 2025',
      message: message || '',
      subject: subject || 'Registration Confirmation',
      reply_to: 'noreply@deogratias2025.com',
    },
    PUBLIC_KEY
  );
}

// Initialize EmailJS with public key
export function initEmailJS() {
  emailjs.init(PUBLIC_KEY);
}
