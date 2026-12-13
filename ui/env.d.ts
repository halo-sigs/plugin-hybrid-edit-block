/// <reference types="vite/client" />
/// <reference types="unplugin-icons/types/vue" />

declare module "*.vue" {
  import Vue from "vue";
  export default Vue;
}

declare module "turndown-plugin-gfm";

declare module "@susisu/mte-kernel";
