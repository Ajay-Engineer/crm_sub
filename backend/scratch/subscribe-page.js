require('dotenv').config();

async function run() {
  const token = process.env.META_ACCESS_TOKEN;
  if (!token) {
    console.error('No META_ACCESS_TOKEN found in .env');
    process.exit(1);
  }

  try {
    console.log('Inspecting token...');
    // We can call /me and check the response metadata, or debug_token
    const debugUrl = `https://graph.facebook.com/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(token)}`;
    const debugRes = await fetch(debugUrl);
    const debugData = await debugRes.json();
    
    if (debugData.error) {
      // If debug_token requires an app token, we can fall back to inspecting /me
      console.log('debug_token failed, falling back to inspecting token type via /me...');
      const meRes = await fetch(`https://graph.facebook.com/v23.0/me?access_token=${encodeURIComponent(token)}`);
      const meData = await meRes.json();
      console.log('Token /me response:', meData);
      
      const accountsRes = await fetch(`https://graph.facebook.com/v23.0/me/accounts?access_token=${encodeURIComponent(token)}`);
      const accountsData = await accountsRes.json();
      console.log('Token accounts response:', accountsData);
    } else {
      console.log('Token Debugger Response:', debugData.data);
    }
  } catch (error) {
    console.error('\nError connecting to Meta Graph API:', error.message);
  }
}

run();
