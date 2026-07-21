# Orbit Society Shopify Integration Runbook

## Current MCP Status

The Shopify MCP/plugin is installed according to the local conversation history, but no Shopify MCP tools are currently exposed in this Codex session. Tool discovery returned Sites and Node REPL tools, not Shopify store/admin tools.

Before store population work, reconnect or reload the Shopify MCP so Codex exposes Shopify Admin/Storefront actions. If the MCP is not available, the same work can be done through Shopify Admin GraphQL API scripts.

## Required Access

Use a development store first.

Credentials and permissions needed:

- Shopify admin login for the target store.
- Store owner or staff access with Apps and channels permission.
- Products permission: create, edit, publish.
- Collections permission: create, edit, publish.
- Content/files permission if product media will be uploaded through Admin.
- Online Store or Headless/Hydrogen sales channel access.
- Storefront API access token for the Astro storefront.
- Admin API access token for scripted population.

Minimum API scopes:

- Storefront API: `unauthenticated_read_product_listings`.
- Storefront API with richer data: token-based access for product tags, metafields, metaobjects, menus, and customer data.
- Admin API: `write_products`, `read_products`.
- Admin metafields: same mutation access as the owner resource, so product metafields require product write access.

Never commit Admin API tokens. Put runtime values in `.env` locally and the hosting provider environment variables later.

Suggested local env names:

```env
SHOPIFY_STORE_DOMAIN=your-store.myshopify.com
SHOPIFY_STOREFRONT_API_TOKEN=...
SHOPIFY_ADMIN_API_TOKEN=...
SHOPIFY_API_VERSION=2026-04
```

## Recommended Integration Order

1. Create or select the Shopify development store.
2. Install/enable the Headless or Hydrogen sales channel.
3. Generate the Storefront API token.
4. Create an Admin API custom app token for demo population.
5. Add `.env` values locally.
6. Add an Astro Shopify API helper that calls:
   `https://{shop}.myshopify.com/api/{api_version}/graphql.json`
7. Replace hardcoded home page product arrays with Storefront API queries.
8. Keep current static image assets as fallback until Shopify media URLs are populated and verified.
9. Create demo product metafield definitions.
10. Create demo products and variants.
11. Upload or attach product media.
12. Create collections.
13. Publish products and collections to the storefront sales channel.
14. Validate Storefront API queries return the expected handles, SEO fields, images, variants, and collection membership.
15. Run Lighthouse again after the Shopify data path is live, because remote Shopify image/CDN behavior can change LCP.

## Data Model For Demo Population

Products to create from the current home page:

- Cosmic Singularity Raglan
- One Point Tee - Oversized
- Event Horizon Tee - Acid Wash
- Orbit Half-Zip - Eclipse
- Stellar Drift Tee - Orbit Wash
- Gridfall Wide Denim

Recommended collections:

- New Arrivals
- Fall 2026
- Tops
- Shirts
- Bottoms
- Outerwear
- Featured / Hero

Product fields:

- title
- handle
- vendor: `The Orbit Society`
- productType
- tags
- descriptionHtml
- status
- options: Size, Color
- variants with price and inventory policy
- media alt text
- seo title
- seo description

Metafields:

- `custom.spec`
- `custom.transmission`
- `custom.drop`
- `custom.hero_subheading`
- `custom.hero_body`
- `custom.display_order`
- `custom.badge`

If these metafields must be readable by the Astro storefront, create metafield definitions with Storefront access set to public read.

For this Astro/headless demo, the practical path is Admin API or MCP-driven store setup because there is not yet a Shopify app in this repo. If we later create a real Shopify app, define app-owned metafields in `shopify.app.toml` instead of hand-creating those definitions in code.

## Astro Storefront Query Shape

Use Storefront API for public reads:

```graphql
query HomeProducts($collectionHandle: String!) {
  collection(handle: $collectionHandle) {
    id
    title
    handle
    seo {
      title
      description
    }
    products(first: 12) {
      nodes {
        id
        title
        handle
        description
        productType
        tags
        featuredImage {
          url
          altText
          width
          height
        }
        priceRange {
          minVariantPrice {
            amount
            currencyCode
          }
        }
        metafield(namespace: "custom", key: "spec") {
          value
        }
      }
    }
  }
}
```

## Population Path

If Shopify MCP exposes admin tools:

1. Verify store identity.
2. List existing products/collections to avoid duplicates.
3. Create metafield definitions.
4. Create products.
5. Create variants.
6. Attach media.
7. Create collections.
8. Assign products to collections.
9. Publish everything to the storefront sales channel.
10. Query Storefront API and compare results against the current Astro homepage.

If MCP is not exposed:

1. Use Admin GraphQL API with the Admin token.
2. Use `productCreate` for simple product creation.
3. Use `productVariantsBulkCreate` or `productSet` for multi-variant products.
4. Use `collectionCreate` for collections.
5. Use Admin API metafield definitions and `metafieldsSet` for structured demo SEO/content data.
6. Use `publishablePublish` after collection creation because collections are unpublished by default.

## SEO Integration

Yes, SEO fields can be included during demo population.

Use Shopify native SEO fields for:

- product SEO title
- product SEO description
- collection SEO title
- collection SEO description

Use metafields for content that is not native SEO, such as hero copy, drop labels, product specs, badges, ordering, and editorial homepage text.

## Newsletter

For demo/basic Shopify use, Shopify already has customer records and customer email marketing consent fields. If the client wants serious email flows, segmentation, abandoned-cart, and automation, use Klaviyo or Shopify Email later.

Recommended demo path:

1. Wire newsletter form to create/update a Shopify customer.
2. Set email marketing consent if legally appropriate.
3. Keep the current form UI.
4. Add explicit consent copy before production.

## Acceptance Checklist

- Storefront token works from local Astro.
- Admin token works only server-side/scripts, never in browser.
- Home page renders from Shopify product/collection data.
- Products have handles, images, prices, variants, SEO fields, and metafields.
- Collections are published and queryable.
- Lighthouse rerun is done after Shopify CDN images are live.
- No API tokens are committed.
