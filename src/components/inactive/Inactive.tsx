import type { ReactNode } from "react";
import Box from "@mui/material/Box";

/**
 * Shows content that is not available right now, e.g. a feature this account may not use: dimmed with the theme's
 * opacity for disabled controls (palette.action.disabledOpacity, like a disabled MUI button), and inert, so it
 * cannot be focused, clicked or read as usable. Say why next to it, outside this wrapper, so everyone can read it.
 */
export function Inactive({ inactive = true, children }: { inactive?: boolean; children: ReactNode }) {
  if (!inactive) return children;
  return (
    <Box inert data-inactive sx={{ opacity: (theme) => theme.palette.action.disabledOpacity, userSelect: "none" }}>
      {children}
    </Box>
  );
}
