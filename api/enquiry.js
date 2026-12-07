module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed. Submit the enquiry form on the website.' });
  }
  const { fullName, email, audience, subject, message } = req.body || {};
  const clean = value => typeof value === 'string' ? value.trim() : '';
  const name = clean(fullName), senderEmail = clean(email), type = clean(audience);
  const interest = clean(subject), body = clean(message);
  if (!name || !senderEmail || !type || !body) return res.status(400).json({ error: 'Please complete all required fields.' });
  if (name.length > 150 || senderEmail.length > 254 || type.length > 100 || interest.length > 200 || body.length > 10000) {
    return res.status(400).json({ error: 'One or more fields are too long.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  const required = ['ZOHO_CLIENT_ID','ZOHO_CLIENT_SECRET','ZOHO_REFRESH_TOKEN','ZOHO_ACCOUNT_ID'];
  const missing = required.filter(key => !process.env[key]);
  if (missing.length) return res.status(503).json({ error: 'The enquiry service is not fully connected yet. Please email info@charteredschoolsusa.org directly.' });
  try {
    const tokenResponse = await fetch('https://accounts.zoho.com/oauth/v2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: process.env.ZOHO_CLIENT_ID,
        client_secret: process.env.ZOHO_CLIENT_SECRET,
        refresh_token: process.env.ZOHO_REFRESH_TOKEN
      })
    });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) {
      console.error('Zoho refresh failed:', token.error || tokenResponse.status);
      return res.status(502).json({ error: 'Email service authentication failed. Please contact the website administrator.' });
    }
    const content = [
      'New website enquiry - Chartered Schools USA',
      '',
      'Full name: ' + name,
      'Email: ' + senderEmail,
      'Enquirer type: ' + type,
      'Area of interest: ' + (interest || 'Not specified'),
      '',
      'Message:',
      body
    ].join('\n');
    const sendResponse = await fetch('https://mail.zoho.com/api/accounts/' + encodeURIComponent(process.env.ZOHO_ACCOUNT_ID) + '/messages', {
      method: 'POST',
      headers: {
        Authorization: 'Zoho-oauthtoken ' + token.access_token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        fromAddress: process.env.ZOHO_EMAIL || 'info@charteredschoolsusa.org',
        toAddress: process.env.ENQUIRY_TO || 'info@charteredschoolsusa.org',
        subject: 'Website enquiry: ' + (interest || type),
        content,
        mailFormat: 'plaintext'
      })
    });
    const result = await sendResponse.json().catch(() => ({}));
    if (!sendResponse.ok || (result.status && result.status.code && Number(result.status.code) >= 400)) {
      console.error('Zoho send failed:', result);
      return res.status(502).json({ error: 'Zoho could not deliver the enquiry. Please try again or email info@charteredschoolsusa.org.' });
    }
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Enquiry send error:', error);
    return res.status(500).json({ error: 'We could not send your enquiry right now. Please try again.' });
  }
};
