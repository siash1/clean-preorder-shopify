import prisma from "../db.server";

export async function action({ request }) {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const formData = await request.formData();

    const email = String(formData.get("email") || "").trim();
    const productId = String(formData.get("productId") || "").trim();
    const variantId = String(formData.get("variantId") || "").trim();
    const productTitle = String(formData.get("productTitle") || "").trim();
    const variantTitle = String(formData.get("variantTitle") || "").trim();
    const shop = String(formData.get("shop") || "").trim();

    if (!email || !productId || !variantId) {
      return new Response(JSON.stringify({ error: "Missing fields" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    await prisma.waitlist.create({
      data: {
        email,
        productId,
        variantId,
        productTitle,
        variantTitle,
        shop,
      },
    });

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[waitlist] error", error);

    return new Response(JSON.stringify({ error: "Server error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
