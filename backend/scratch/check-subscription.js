require('dotenv').config();

async function run() {
  const token = process.env.META_ACCESS_TOKEN;
  const pageId = '1256165860913120'; // Suburb Experts Page ID

  if (!token) {
    console.error('No META_ACCESS_TOKEN found in .env');
    process.exit(1);
  }

  try {
    console.log('Querying Page Subscribed Apps list...');
    const url = `https://graph.facebook.com/v23.0/${pageId}/subscribed_apps?access_token=${encodeURIComponent(token)}`;
    const res = await fetch(url);
    const data = await res.json();
    
    console.log('API Response:', JSON.stringify(data, null, 2));
  } catch (error) {
    console.error('Error connecting to Meta Graph API:', error.message);
  }
}

run();
