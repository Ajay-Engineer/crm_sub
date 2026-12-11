const cfg = require('../config/env');

const base = () => `https://graph.facebook.com/${cfg.meta.version}/${cfg.meta.phoneId}`;

function formatPhone(phone) {
  if (!phone) return '';
  let clean = String(phone).replace(/[^0-9]/g, '');
  if (clean.startsWith('04') && clean.length === 10) {
    clean = '61' + clean.slice(1);
  } else if (clean.startsWith('4') && clean.length === 9) {
    clean = '61' + clean;
  }
  return clean;
}

async function post(path, body) {
  if (!cfg.meta.token || !cfg.meta.phoneId) {
    // Not configured yet. Do not pretend it sent.
    const e = new Error('WhatsApp is not configured. Set META_ACCESS_TOKEN and META_PHONE_NUMBER_ID.');
    e.status = 503; e.code = 'meta_not_configured';
    throw e;
  }
  const res = await fetch(`${base()}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.meta.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(json?.error?.message || `WhatsApp API returned ${res.status}`);
    e.status = 502; e.code = 'meta_error'; e.meta = json;
    throw e;
  }
  return json;
}

/** Free-form. Only valid inside an open 24 hour customer service window. */
const cleanPhone = (p) => String(p || "").replace(/\D/g, "");

const sendText = (to, body) =>

  post('/messages', { messaging_product: 'whatsapp', to: formatPhone(to), type: 'text', text: { body } });

/** Template. The only message type that can open a conversation. */
const sendTemplate = async (to, name, language, components) => {
  const lang = language || 'en';
  try {
    return await post('/messages', {
      messaging_product: 'whatsapp',
      to: formatPhone(to),
      type: 'template',
      template: {
        name,
        language: { code: lang },
        components: components || []
      }
    });
  } catch (err) {
    // If the template was not found under specified language (e.g. en_AU), fallback to 'en' or 'en_US'
    if (err?.meta?.error?.code === 132001 && lang !== 'en') {
      try {
        return await post('/messages', {
          messaging_product: 'whatsapp',
          to: formatPhone(to),
          type: 'template',
          template: {
            name,
            language: { code: 'en' },
            components: components || []
          }
        });
      } catch (err2) {
        if (err2?.meta?.error?.code === 132001 && lang !== 'en_US') {
          return await post('/messages', {
            messaging_product: 'whatsapp',
            to: formatPhone(to),
            type: 'template',
            template: {
              name,
              language: { code: 'en_US' },
              components: components || []
            }
          });
        }
        throw err2;
      }
    }
    throw err;
  }
};

/** Media arrives as an id. Fetch a short-lived URL, then download server side. */
async function getMediaUrl(mediaId) {
  const res = await fetch(`https://graph.facebook.com/${cfg.meta.version}/${mediaId}`,
    { headers: { Authorization: `Bearer ${cfg.meta.token}` } });
  const json = await res.json();
  return json.url;
}


/** Interactive WhatsApp Flow. Allows native form completion directly inside WhatsApp */
const sendFlow = async (to, { flowId, header, body, footer, ctaText, screen = 'QUESTIONNAIRE', flowToken }) => {
  return await post('/messages', {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: formatPhone(to),
    type: 'interactive',
    interactive: {
      type: 'flow',
      ...(header ? { header: { type: 'text', text: header } } : {}),
      body: { text: body },
      ...(footer ? { footer: { text: footer } } : {}),
      action: {
        name: 'flow',
        parameters: {
          flow_message_version: '3',
          flow_token: flowToken || `lead_${Date.now()}`,
          flow_id: flowId,
          flow_cta: ctaText || 'Start (30 seconds)',
          flow_action: 'navigate',
          flow_action_payload: {
            screen
          }
        }
      }
    }
  });
};

module.exports = { sendText, sendTemplate, sendFlow, getMediaUrl, formatPhone };
