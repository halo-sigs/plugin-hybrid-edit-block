import {
  defineConfig,
  presetIcons,
  presetWind4,
  transformerCompileClass,
} from "unocss";
import presetHaloDesignTokens from "@halo-dev/design-tokens/unocss";

const pluginId = "hybrid-edit-block";
const variablePrefix = `${pluginId}-`;
const haloDesignTokens = presetHaloDesignTokens({ preset: "wind4" });

haloDesignTokens.preflights = [];

export default defineConfig({
  theme: {
    colors: {
      white: "var(--color-white, #fff)",
      black: "var(--color-black, #000)",
    },
  },
  outputToCssLayers: {
    cssLayerName: (layer) => `halo-plugins.${pluginId}.${layer}`,
  },
  presets: [
    presetWind4({
      variablePrefix,
      dark: {
        dark: '[data-theme="dark"]',
      },
      preflights: {
        reset: false,
        theme: false,
        property: false,
      },
    }),
    haloDesignTokens,
    presetIcons({
      warn: true,
    }),
  ],
  shortcuts: {
    rounded: [
      {
        "border-radius": "var(--ui-radius-sm, 0.25rem)",
      },
    ],
    "rounded-base": [
      {
        "border-radius": "var(--ui-radius)",
      },
    ],
    "text-sm": [
      {
        "font-size": "var(--text-sm, 0.875rem)",
        "line-height": "var(--text-sm--line-height, calc(1.25 / 0.875))",
      },
    ],
    "text-control-md": [
      {
        "font-size": "var(--ui-control-font-size-md)",
        "line-height": "var(--ui-control-line-height-md)",
      },
    ],
    "font-medium": [
      {
        "font-weight": "var(--font-weight-medium, 500)",
      },
    ],
    "transition-all": [
      {
        "transition-property": "all",
        "transition-duration":
          "var(--hybrid-edit-block-duration, var(--default-transition-duration, 150ms))",
        "transition-timing-function":
          "var(--default-transition-timing-function, cubic-bezier(0.4, 0, 0.2, 1))",
      },
    ],
    "transition-transform": [
      {
        "transition-property": "transform, translate, scale, rotate",
        "transition-duration":
          "var(--hybrid-edit-block-duration, var(--default-transition-duration, 150ms))",
        "transition-timing-function":
          "var(--default-transition-timing-function, cubic-bezier(0.4, 0, 0.2, 1))",
      },
    ],
  },
  postprocess: [
    (util) => {
      if (util.selector?.startsWith("@property --un-")) {
        util.selector = util.selector.replace(
          "@property --un-",
          `@property --${variablePrefix}`
        );
      }
      return util;
    },
  ],
  transformers: [transformerCompileClass()],
});
