module.exports = function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const clientId = process.env.ZOHO_CLIENT_ID;
  const clientSecret = process.env.ZOHO_CLIENT_SECRET;
  if (!clientId || !clientSecret) return res.status(503).send('Zoho OAuth is not configured. Add ZOHO_CLIENT_SECRET in Vercel.');
  const redirectUri = 'https://charteredschoolsusa.org/api/zoho/callback';
  const params = new URLSearchParams({
    scope: 'ZohoMail.accounts.READ,ZohoMail.messages.CREATE',
    client_id: clientId,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    redirect_uri: redirectUri
  });
  res.setHeader('Cache-Control', 'no-store');
  return res.redirect('https://accounts.zoho.com/oauth/v2/auth?' + params.toString());
};
