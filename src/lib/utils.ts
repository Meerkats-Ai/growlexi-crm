import { createCn } from "cn/config";

/**
 * Class merging, taught the design system's custom utilities so that
 * e.g. `text-h4` (a font size) does not get dropped as a conflicting colour
 * when combined with `text-ink`.
 */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [
        { text: ["display", "h1", "h2", "h3", "h4", "lead", "body", "body-sm", "label", "caption"] },
      ],
      shadow: [{ shadow: ["card", "card-hover"] }],
    },
  },
});
