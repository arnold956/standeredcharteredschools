module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).send('Method not allowed');
  const code = req.query.code;
  if (!code) return res.status(400).send('Zoho authorization was not completed. Please try connecting again.');
  const clientId = process.env.ZOHO_CLIENT_ID;
  const clientSecret = process.env.ZOHO_CLIENT_SECRET;
  const redirectUri = 'https://charteredschoolsusa.org/api/zoho/callback';
  if (!clientId || !clientSecret) return res.status(503).send('Zoho OAuth credentials are not configured.');
  try {
    const tokenResponse = await fetch('https://accounts.zoho.com/oauth/v2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        code
      })
    });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.refresh_token) {
      console.error('Zoho token exchange failed:', token.error || tokenResponse.status);
      return res.status(400).send('Zoho did not return a refresh token. Revoke this app in Zoho Accounts and reconnect, ensuring offline access is approved.');
    }
    const accountsResponse = await fetch('https://mail.zoho.com/api/accounts', {
      headers: { Authorization: 'Zoho-oauthtoken ' + token.access_token }
    });
    const accounts = await accountsResponse.json();
    if (!accountsResponse.ok || !Array.isArray(accounts.data) || !accounts.data.length) {
      console.error('Zoho account lookup failed:', accounts);
      return res.status(502).send('Authorization succeeded, but Zoho did not return a Mail account ID. Check that the authorized Zoho user has an active Zoho Mail mailbox.');
    }
    const accountId = String(accounts.data[0].accountId);
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Referrer-Policy', 'no-referrer');
    return res.status(200).send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Zoho connected</title></head><body style="font:16px Arial;max-width:760px;margin:48px auto;padding:0 20px;color:#17212b"><h1>Zoho authorization successful</h1><p>Copy these values into the Vercel project environment variables for Production. Keep the refresh token private.</p><p><b>ZOHO_REFRESH_TOKEN</b></p><textarea readonly style="width:100%;min-height:90px">${token.refresh_token}</textarea><p><b>ZOHO_ACCOUNT_ID</b></p><input readonly style="width:100%;padding:12px" value="${accountId}"><p>After saving both values in Vercel, redeploy the project. You can then test the website enquiry form.</p><p>For security, close this page after copying the values.</p></body></html>`);
  } catch (error) {
    console.error('Zoho callback error:', error);
    return res.status(500).send('Could not complete Zoho authorization. Please try again.');
  }
};
