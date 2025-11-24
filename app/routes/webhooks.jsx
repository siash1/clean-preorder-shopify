// app/routes/webhooks.jsx
import prisma from "../db.server";
import { authenticate } from "../shopify.server";
import { sendWaitlistEmail } from "../utils/email.server";

export async function action({ request }) {
  const { topic, shop, admin, session, payload } =
    await authenticate.webhook(request);

  console.log(`[Clean Preorder] Webhook received: ${topic} from ${shop}`);

  try {
    // Webhooks can still arrive after uninstall or from CLI tests
    if (!session || !admin) {
      console.warn(
        "[Clean Preorder] No admin/session in webhook context (app may be uninstalled or this is a CLI test webhook)"
      );
      return new Response(null, { status: 200 });
    }

    if (topic === "INVENTORY_LEVELS_UPDATE") {
      await handleInventoryUpdate({ shop, admin });
    }

    if (topic === "APP_UNINSTALLED") {
      await prisma.waitlist.deleteMany({ where: { shop } });
      console.log(`[Clean Preorder] Cleaned waitlist for ${shop}`);
    }
  } catch (err) {
    console.error("[Clean Preorder] Webhook handler error:", err);
  }

  return new Response(null, { status: 200 });
}

async function handleInventoryUpdate({ shop, admin }) {
  console.log("[Clean Preorder] Handling inventory update for", shop);

  // 🔍 sanity check so we don't crash silently again
  if (!prisma) {
    console.error("[Clean Preorder] Prisma is undefined in webhook");
    return;
  }
  if (!prisma.waitlist) {
    console.error(
      "[Clean Preorder] prisma.waitlist is undefined. Check Prisma client + model name."
    );
    return;
  }

  // Find pending waitlist entries
  const pending = await prisma.waitlist.findMany({
    where: { shop, status: "PENDING" },
  });

  console.log(`[Clean Preorder] Checking ${pending.length} waitlist entries`);

  for (const entry of pending) {
    try {
      const variantGid = `gid://shopify/ProductVariant/${entry.variantId}`;

      const response = await admin.graphql(
        `#graphql
          query VariantForWaitlist($id: ID!) {
            productVariant(id: $id) {
              id
              title
              availableForSale
              inventoryQuantity
              product {
                id
                title
                handle
                onlineStoreUrl
              }
            }
          }
        `,
        {
          variables: { id: variantGid },
        }
      );

      const data = await response.json();
      const variant = data.data?.productVariant;

      if (!variant) {
        console.warn("[Clean Preorder] Variant not found", variantGid);
        continue;
      }

      const qty = variant.inventoryQuantity ?? 0;
      const isAvailable = variant.availableForSale && qty > 0;

      if (!isAvailable) {
        console.log(
          "[Clean Preorder] Variant not available for sale yet",
          variantGid,
          "qty:",
          qty
        );
        continue;
      }

      const product = variant.product;
      const productUrl =
        product.onlineStoreUrl || `https://${shop}/products/${product.handle}`;

      await sendWaitlistEmail({
        shop,
        to: entry.email,
        productTitle: entry.productTitle,
        variantTitle: entry.variantTitle,
        productUrl,
      });

      await prisma.waitlist.update({
        where: { id: entry.id },
        data: { status: "SENT", sentAt: new Date() },
      });

      console.log(
        `[Clean Preorder] Email sent + updated waitlist: ${entry.email}`
      );
    } catch (err) {
      console.error("[Clean Preorder] Entry error:", entry.id, err);
    }
  }
}
