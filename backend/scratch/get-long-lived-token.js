require('dotenv').config();

async function run() {
  const shortLivedToken = process.env.META_ACCESS_TOKEN;
  const appId = '1598686728374209'; // suburbcrm App ID
  const appSecret = process.env.META_APP_SECRET;

  if (!shortLivedToken) {
    console.error('No META_ACCESS_TOKEN found in .env');
    process.exit(1);
  }

  if (!appSecret) {
    console.error('No META_APP_SECRET found in .env');
    process.exit(1);
  }

  try {
    console.log('1. Exchanging short-lived token for a long-lived User Access Token...');
    const exchangeUrl = `https://graph.facebook.com/v23.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${appId}&client_secret=${appSecret}&fb_exchange_token=${encodeURIComponent(shortLivedToken)}`;
    const exchangeRes = await fetch(exchangeUrl);
    const exchangeData = await exchangeRes.json();

    if (exchangeData.error) {
      throw new Error(`Exchange failed: ${JSON.stringify(exchangeData.error)}`);
    }

    const longLivedUserToken = exchangeData.access_token;
    console.log('SUCCESS: Got long-lived User Access Token.');

    console.log('\n2. Fetching Page Access Token for "Suburb Experts"...');
    const accountsUrl = `https://graph.facebook.com/v23.0/me/accounts?access_token=${encodeURIComponent(longLivedUserToken)}`;
    const accountsRes = await fetch(accountsUrl);
    const accountsData = await accountsRes.json();

    if (accountsData.error) {
      throw new Error(`Fetching accounts failed: ${JSON.stringify(accountsData.error)}`);
    }

    const pages = accountsData.data;
    if (!pages || pages.length === 0) {
      throw new Error('No Pages found associated with this token.');
    }

    const targetPage = pages.find(p => p.name.toLowerCase().includes('suburb experts'));
    if (!targetPage) {
      throw new Error('Could not find Page named "Suburb Experts" in the response.');
    }

    const neverExpiringPageToken = targetPage.access_token;
    console.log(`SUCCESS: Page ID: ${targetPage.id}`);
    console.log('\n---------------- NEVER-EXPIRING PAGE ACCESS TOKEN ----------------');
    console.log(neverExpiringPageToken);
    console.log('------------------------------------------------------------------\n');

    console.log('3. Subscribing App to Page webhook events using the never-expiring token...');
    const subscribeUrl = `https://graph.facebook.com/v23.0/${targetPage.id}/subscribed_apps?access_token=${encodeURIComponent(neverExpiringPageToken)}&subscribed_fields=leadgen`;
    const subscribeRes = await fetch(subscribeUrl, { method: 'POST' });
    const subscribeData = await subscribeRes.json();

    console.log('Subscription response:', subscribeData);
    if (subscribeData.success) {
      console.log('\nALL STEPS SUCCEEDED! Your Facebook Page is linked to the App using a NEVER-EXPIRING Page Access Token.');
      console.log('Please copy the NEVER-EXPIRING token above and save it to your Render environment variables!');
    } else {
      console.log('\nSubscription failed. Check the response.');
    }

  } catch (error) {
    console.error('\nError running token exchange:', error.message);
  }
}

run();
