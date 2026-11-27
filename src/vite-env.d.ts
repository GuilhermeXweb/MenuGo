interface ImportMetaEnv {
  readonly VITE_PUBLIC_APP_URL?: string;
  readonly PROD: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
