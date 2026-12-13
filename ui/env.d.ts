/// <reference types="vite/client" />

declare module "*.vue" {
  import Vue from "vue";
  export default Vue;
}

declare module "turndown-plugin-gfm";

declare module "@susisu/mte-kernel";
