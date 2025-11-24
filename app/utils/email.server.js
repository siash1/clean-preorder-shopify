// app/utils/email.server.js

// In Remix on Node 18+, `fetch` is available globally.
// This helper is intentionally simple so you can later swap in Shopify Email / Klaviyo.

export async function sendWaitlistEmail({
  shop,
  to,
  productTitle,
  variantTitle,
  productUrl,
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.FROM_EMAIL || "no-reply@" + shop;

  // Dev fallback: don't break if no provider configured yet
  if (!apiKey) {
    console.log("[Clean Preorder] (DEV) Would send email:", {
      shop,
      to,
      productTitle,
      variantTitle,
      productUrl,
    });
    return;
  }

  const subject = `Back in stock: ${productTitle}${variantTitle ? " - " + variantTitle : ""}`;
  const bodyHtml = `
    <p>Good news!</p>
    <p><strong>${productTitle}${variantTitle ? " – " + variantTitle : ""}</strong> is now available.</p>
    <p><a href="${productUrl}" target="_blank" rel="noopener noreferrer">Click here to buy it now</a>.</p>
    <p>Thank you,<br/>${shop}</p>
  `;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to,
        subject,
        html: bodyHtml,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error("[Clean Preorder] Failed to send email", res.status, text);
    }
  } catch (err) {
    console.error("[Clean Preorder] Email error", err);
  }
}
