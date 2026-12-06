// Text for the demo data (scripts/seedDemo.js). Placeholders: {n} order/ticket-like number,
// {amt} amount, {plan} plan name, {day} weekday, {app} product area.
const FIRST = [
  'Aisha', 'Marco', 'Chloe', 'Daniel', 'Elena', 'Farid', 'Grace', 'Hiro', 'Ingrid', 'Jamal', 'Katya', 'Liam', 'Mei', 'Noah', 'Olga', 'Pedro', 'Quinn', 'Rosa', 'Sven', 'Tara',
  'Umar', 'Vera', 'Wen', 'Xavier', 'Yara', 'Zane', 'Amelia', 'Bruno', 'Camila', 'Dev', 'Esme', 'Felix', 'Greta', 'Hassan', 'Isla', 'Jonas', 'Keira', 'Leo', 'Maya', 'Nico',
];
const LAST = [
  'Khan', 'Rossi', 'Dubois', 'Whitaker', 'Petrova', 'Haddad', 'Lee', 'Sato', 'Larsen', 'Brown', 'Ivanova', 'Walsh', 'Chen', 'Lindqvist', 'Novak', 'Alvarez', 'Murphy', 'Silva', 'Berg', 'Patel',
  'Aziz', 'Fischer', 'Zhang', 'Moreau', 'Nasser', 'Cole', 'Hughes', 'Costa', 'Ortega', 'Mehta', 'Clarke', 'Weber', 'Lund', 'Karim', 'Foster', 'Novotny', 'Flynn', 'Duarte', 'Cohen', 'Okoye',
];
const DOMAINS = ['gmail.com', 'outlook.com', 'yahoo.com', 'proton.me', 'acme-corp.com', 'northwind.io', 'bluepeak.co', 'fabrikam.net', 'initech.com', 'globex.org'];
const PLANS = ['Starter', 'Pro', 'Team', 'Business'];
const AREAS = ['dashboard', 'reports page', 'mobile app', 'API', 'billing page', 'integrations screen', 'inbox'];

// category -> [subject, body, keywords]
const TEMPLATES = {
  billing: [
    ['Charged twice this month', 'I was charged twice for my {plan} subscription on the 1st. Both charges of {amt} show on my card. Please sort this out.', ['charged twice', 'duplicate charge']],
    ['Where can I download my invoice?', 'Hi, I need the PDF invoice for last month for my accountant. I cannot find where to download it.', ['invoice', 'download']],
    ['Update billing address', 'We moved offices. How do I change the billing address that appears on our invoices?', ['billing address']],
    ['VAT number missing from invoice', 'Our VAT number is not printed on the latest invoice. We need it for tax compliance, can you add it?', ['VAT', 'invoice']],
    ['Question about my last payment', 'The amount of {amt} taken on {day} is higher than my plan price. Can you explain what it includes?', ['payment', 'amount']],
    ['Change my payment method', 'My card expires next month. How do I update the payment method on my {plan} plan?', ['payment method', 'card']],
    ['Unexpected renewal charge', 'I was billed {amt} for an annual renewal and I did not expect it. I thought I was on monthly billing.', ['renewal', 'billed']],
    ['Receipt for my payment', 'Could you send me a receipt for the payment of {amt}? My company needs it for expenses.', ['receipt', 'payment']],
    ['Price of the {plan} plan', 'What is the current price for the {plan} plan and is there a discount for yearly billing?', ['price', 'plan']],
  ],
  refund: [
    ['Refund for annual plan', 'I upgraded to the annual {plan} plan by mistake yesterday. Can I get a refund and switch back to monthly?', ['refund', 'annual']],
    ['Requesting a refund', 'The service has not worked for me this month and I would like my money back, {amt}, please.', ['refund', 'money back']],
    ['Refund not received', 'You approved my refund last week but I have not seen it on my bank statement yet. How long does it take?', ['refund', 'statement']],
    ['Cancel and refund please', 'Please cancel my subscription and refund the last charge of {amt}. I was not using the product at all.', ['cancel', 'refund']],
    ['Refund for duplicate payment', 'I paid twice for the same order and need the extra {amt} refunded to my card.', ['refund', 'duplicate payment']],
    ['Partial refund for downtime', 'We had hours of downtime last week and our team could not work. We would like a partial refund.', ['refund', 'downtime']],
  ],
  technical: [
    ['Dashboard not loading on Safari', 'The {app} shows a blank page on Safari 17. Chrome works fine. Console shows a script error.', ['Safari', 'blank page']],
    ['API returning 500 errors', 'Calls to /v2/orders have been returning HTTP 500 for the last 20 minutes. This breaks our checkout flow.', ['500', 'API']],
    ['CSV export is empty', 'When I export tickets to CSV the file only has the header row and no data. Tried three times.', ['CSV', 'export']],
    ['Mobile app crashes on launch', 'After updating to version 4.2 the Android app crashes immediately when I open it. Phone: Pixel 7.', ['crash', 'Android']],
    ['Webhook signature mismatch', 'Our webhook verification fails since the keys were rotated. Which secret should we validate against?', ['webhook', 'signature']],
    ['Slack integration stopped working', 'Notifications stopped posting to our Slack channel yesterday. We reconnected twice with no luck.', ['Slack', 'integration']],
    ['Page is very slow', 'The {app} takes over 30 seconds to load since this morning. Is there an outage?', ['slow', 'outage']],
    ['Error when uploading attachment', 'Uploading a PDF attachment fails with "unknown error". Files under 1 MB work, larger ones do not.', ['upload', 'error']],
    ['Login loop after update', 'After the latest update I get stuck in a login loop on the web app. Cleared cookies, still happens.', ['login', 'loop']],
  ],
  account: [
    ['2FA code never arrives', 'I have tried logging in five times and the verification code SMS never comes. I am locked out.', ['2FA', 'locked out']],
    ['Reset my password', 'I forgot my password and the reset email is not arriving. Please help me get back into my account.', ['password', 'reset']],
    ['Change email address on account', 'How can I change the email address linked to my account? I no longer use the old one.', ['email address', 'account']],
    ['Add a teammate to our workspace', 'I would like to invite two colleagues to our {plan} workspace. Where do I do that?', ['invite', 'workspace']],
    ['Delete my account', 'Please delete my account and all personal data associated with it, as per GDPR.', ['delete', 'GDPR']],
    ['Account suspended without notice', 'My account was suspended this morning and I did not get any explanation. I need access today.', ['suspended', 'access']],
    ['Cannot sign in with Google', 'The Continue with Google button just spins and never signs me in. Password login works.', ['Google', 'sign in']],
    ['Transfer ownership of workspace', 'Our admin left the company. How do I transfer ownership of the workspace to me?', ['ownership', 'admin']],
  ],
  shipping: [
    ["Order hasn't arrived", 'Order #{n} was due three days ago and the tracking has not updated since Monday.', ['order', 'tracking']],
    ['Change delivery address', 'Can I change the delivery address for order #{n}? It has not shipped yet.', ['delivery address']],
    ['Package arrived damaged', 'The box was crushed and the device screen is cracked. I have photos of the damage.', ['damaged', 'package']],
    ['Wrong item delivered', 'I ordered the black version but received the white one in order #{n}. How do I swap it?', ['wrong item', 'order']],
    ['Delivery to a different country', 'Do you ship to Norway and how long does international delivery usually take?', ['shipping', 'international']],
    ['Tracking number not working', 'The tracking number for order #{n} says not found on the carrier site. Is it really shipped?', ['tracking number']],
  ],
  feature_request: [
    ['Dark mode for the dashboard', 'It would be great to have a dark mode for the {app}. I work late and the white background is harsh.', ['dark mode', 'feature']],
    ['Feature request: Zapier integration', 'Any plans for a Zapier integration? We would automate a lot of our reporting with it.', ['Zapier', 'integration']],
    ['Export reports as Excel', 'Could you add an Excel export option next to the PDF export on the reports page?', ['export', 'Excel']],
    ['Suggestion: bulk actions', 'Please add bulk actions so we can select many items at once and change status in one go.', ['bulk', 'suggestion']],
    ['Custom roles idea', 'We would love finer permissions, for example read-only users who can see but not edit anything.', ['permissions', 'roles']],
  ],
  general: [
    ['Question about my plan', 'Quick question about what is included in the Team plan versus Pro. Can someone explain?', ['plan', 'question']],
    ['Do you offer a student discount?', 'I am a university student and wondered if there is any educational pricing available.', ['discount', 'student']],
    ['Feedback on the onboarding', 'Just wanted to say the onboarding was smooth. One small thing: the tour could be skipped sooner.', ['feedback', 'onboarding']],
    ['Partnership enquiry', 'We run an agency and would like to talk about a reseller partnership. Who should I contact?', ['partnership', 'reseller']],
    ['Opening hours of support', 'What are your support hours and do you offer phone support on weekends?', ['support hours']],
  ],
};

// The spike: many customers reporting the same failure within about an hour
const SPIKE = [
  ['Payment failed at checkout', 'My payment failed at checkout three times. The card is valid and has funds.'],
  ['Card payment keeps failing', 'Every time I enter my card the payment fails and the page says "transaction declined".'],
  ['Payment declined', 'My card payment was declined even though my bank says there is no problem on their side.'],
  ['Cannot complete payment', 'The payment failed again when I tried to renew my plan. Please help, my account expires today.'],
  ['Checkout payment failure', 'Checkout keeps failing at the payment step. It just says payment failed, try again later.'],
  ['Payment not going through', 'My payment is not going through, it fails every time I click Pay now.'],
  ['Payment failed for upgrade', 'I wanted to upgrade to Pro but the payment failed. My card works everywhere else.'],
];

// Short KB-style answers used as reply text on resolved tickets
const ANSWERS = {
  billing: 'Sorry about the trouble with your billing. I have checked your account and the details are correct; if anything still looks off after 3-5 business days, reply here and our billing team will take a closer look.',
  refund: 'Thanks for getting in touch. Your refund request has been approved and the money will return to the original payment method within 5-10 business days.',
  technical: 'Thanks for the details. Our engineers have looked into this and a fix has been rolled out. Please refresh, and let us know if you still see the problem.',
  account: 'You are all set: we have updated your account access. You can sign in again now; if the code or email still does not arrive, reply here and we will help right away.',
  shipping: 'Thanks for your patience. We have checked with the carrier and your order is on its way; the tracking page will update within 24 hours.',
  feature_request: 'Thank you for the suggestion! I have passed it on to our product team, who review every request when planning the roadmap.',
  general: 'Thanks for reaching out. Happy to help, and if you have any other questions, just reply to this email.',
};

// ML-style labels (what the classifier would have predicted) per backend category
const ML_LABEL = {
  billing: 'Billing inquiry',
  refund: 'Refund request',
  technical: 'Technical issue',
  account: 'Account access',
  shipping: 'Shipping and delivery',
  feature_request: 'Product feedback',
  general: 'General inquiry',
};

module.exports = { FIRST, LAST, DOMAINS, PLANS, AREAS, TEMPLATES, SPIKE, ANSWERS, ML_LABEL };
