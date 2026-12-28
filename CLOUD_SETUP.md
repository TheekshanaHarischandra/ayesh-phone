# Cloud database setup (Supabase)

1. Create a project at supabase.com.
2. **SQL Editor**: paste all of `supabase/cloud_sync.sql` and press **Run**. (Do not run the files in `supabase/migrations`.)
3. **Authentication → Users → Add user**: one email and a long password for the shop. All 3 PCs use this user.
4. **Authentication → Sign In / Providers**: turn **OFF** "Allow new users to sign up". This is required, otherwise an outsider could create an account and read the shop data.
5. Create a `.env` file in the project folder:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=...
   ```
   Never put the `service_role` key here.
6. Run `npm run build` (`npm run package:win` for the installer).
7. **First, the PC that holds the real data**: take a backup, open the app, enter the email, password and PC code `A`, then press the upload button.
8. The other PCs: take a backup, connect, and use codes `B` and `C`. Their local data is replaced by the cloud data.

## Good to know
- While there is no internet, the app pauses saving.
- Invoice numbers look like `INV-202612-A-0001` (the PC code is inside).
- If two PCs sell the last item at once, the cloud accepts the first sale. The second PC shows a "Not saved" message and its bill is cancelled. An item whose stock count is 0 cannot be sold in cloud mode, so keep stock counts correct.
- If you already ran `cloud_sync.sql`, run it again.
- Owner / Staff limits are enforced only in the app, not in the database.
