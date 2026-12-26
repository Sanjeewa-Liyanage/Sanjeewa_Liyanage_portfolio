This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Homepage SEO

The homepage uses local defaults until Supabase is configured. To enable editing, run
`supabase/migrations/202612260001_portfolio_seo.sql` once in the intended Supabase
project's SQL editor. Set these variables locally and on the hosting platform, then rebuild.

```dotenv
SITE_URL=https://sanjeewa.sancoresystems.com
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Use the project's publishable key. Keep database passwords and service keys private.
In Table Editor, edit the public title and description on the / row of portfolio_seo.
Null fields use defaults. After five minutes, the next visit triggers regeneration.
Check the following visit's page source for the new title and description.
Anonymous and authenticated site visitors have read access only.

After deployment, check /robots.txt, /sitemap.xml and the social preview image.
Verify the domain in Google Search Console, submit /sitemap.xml and inspect the homepage.
Override GOOGLE_SITE_VERIFICATION if the property changes.

## Marketing Hub

Open /admin. During local development with npm run dev, choose **Preview without signing in**
to try drafts and scan the local homepage. This option is excluded from production.

1. Run both migrations in supabase/migrations in filename order using the Supabase
   SQL editor. Skip any migration already applied. Use the same project as the homepage.
2. Create a confirmed email/password account in Supabase Authentication.
   Copy its user UUID and run this once in the SQL editor, replacing the placeholder.

   ```sql
   insert into public.portfolio_members (user_id, role)
   values ('YOUR_AUTH_USER_UUID', 'admin');
   ```

3. Sign in at /admin. Use Team access to assign existing Auth users. Viewers can inspect
   and scan, editors can publish and restore defaults, admins can also manage membership.
   Sessions are held in memory. Reloading or an expired token requires signing in again.
   Restore defaults clears the two override fields while keeping the homepage row.
4. Verify anonymous users and viewers cannot update portfolio_seo, editors cannot call
   set_portfolio_role successfully, and a published edit appears on / after refresh.
   Scan all pages checks the current host's sitemap pages, including duplicate titles and descriptions.

Portfolio entries generate public pages under /projects, /experience, /education
and /volunteering. Names determine URLs, so renaming a published entry changes
its link. Add concrete contributions or outcomes under Additional public details.
Project titles containing "coming soon" and projects without descriptions are excluded.

### Optional Google reporting

Enable the Google Search Console API and Google Analytics Data API in Google Cloud.
Create a web OAuth client, configure the consent screen and authorize your exact
JavaScript origins, including http://localhost:3000 for local development.
Set these environment values and restart or rebuild.

```dotenv
NEXT_PUBLIC_GOOGLE_CLIENT_ID=
GA_PROPERTY_ID=
SEARCH_CONSOLE_SITE_URL=
```

Use the numeric GA4 property ID. Search Console defaults to the production URL with
a trailing slash. For a domain property enter sc-domain:yourdomain.com.
Each report requests read-only access from the Google account opening it.
No Google API secret is needed. Reporting reads existing data and does not install tracking.

## Portfolio content

After the Marketing Hub migrations, run
`supabase/migrations/202612260003_portfolio_content.sql` once in the Supabase SQL editor.
It creates a single public record with empty content. Sign in at /admin as an
admin or editor, select **Portfolio editor**, review the bundled data and choose
**Publish changes** to publish the first Supabase copy. Ctrl+Shift+A opens /admin.

The homepage uses the entire published record or falls back to data/portfolio.json
if the row is empty, invalid, missing or unreachable. Empty lists are intentional.
If the record cannot be read safely, editing is disabled. Changes from a stale tab
are rejected. Export your draft, then reload and sign in again to load the latest version.

Saves refresh the homepage cache. Direct database changes use the five-minute
revalidation interval. To update the bundled backup, download JSON from the editor,
review it and commit it as data/portfolio.json. Only store public content.
