import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";

/** The card of the sign-in, registration and setup pages: a heading and what goes below it. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper
      component="section"
      variant="outlined"
      sx={{
        width: "100%",
        maxWidth: 440,
        p: { xs: 3, sm: 4 },
        borderRadius: 3,
        boxShadow: 3,
      }}
    >
      <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mb: 2.5 }}>
        {title}
      </Typography>
      {children}
    </Paper>
  );
}

/** The page around an AuthCard: centered on its own. */
export function AuthPage({ children }: { children: ReactNode }) {
  return (
    <Box component="main" sx={{ minHeight: "100vh", display: "grid", placeContent: "center", justifyItems: "center", p: 2 }}>
      {children}
    </Box>
  );
}
