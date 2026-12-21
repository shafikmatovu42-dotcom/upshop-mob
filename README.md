# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

## Connect to the UPshop Supabase project

1. Copy `.env.example` to `.env.local`.
2. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` using the project's URL and public client key. The mobile app does not need or use the service-role key.
3. Restart the Expo development server after changing environment values.
4. Sign in with an account created in the desktop app. An agent must first confirm the email address with the six-digit code sent during agent creation.

## EAS Build & OTA Updates

1. Bind this project to your Expo account once from this directory:

   ```bash
   npx eas-cli login
   npx eas-cli init
   ```

   This writes `extra.eas.projectId` and `updates.url` into `app.json`.

2. Configure Android signing (`npx eas-cli credentials -p android`) and Apple Developer credentials (`npx eas-cli credentials -p ios`; or use the `preview` profile for iOS simulator builds).

3. In your GitHub repository **Settings → Secrets and variables → Actions**, add:
   - `EXPO_TOKEN` (Expo access token from <https://expo.dev/settings/access-tokens>)
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

   Pushing to `main` or `master` runs `.github/workflows/eas-build.yml` to publish an EAS Update to the `production` branch and trigger Android `.apk` and iOS EAS builds. Installed builds detect available updates and display an **Approve & Update** card in the app sidebar.

The mobile app stores each business's local data in its own SQLite database. Products, including product photos, sync with the desktop app through Supabase; photos use the private `product-photos` bucket. Mobile sales and stock-receiving update product stock for sync, but the sale, purchase, debtor/creditor, and settings records themselves remain local until their sync mappings are implemented.

On web, the navigation menu is opened with the three-dot button at the left of the page header. Use it to reach Home, New sale, Products, Debtors, Creditors, Reports, and Settings.

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
