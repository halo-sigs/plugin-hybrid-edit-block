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
