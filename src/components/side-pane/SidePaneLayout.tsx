"use client";

import type { MouseEvent, ReactNode } from "react";
import Box from "@mui/material/Box";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { PAGE_GUTTER } from "@/components/app-shell/layout";

export interface SidePaneItem {
  href: string;
  label: string;
  current: boolean;
  /** E.g. to scroll to a section of the same page instead of following the link. */
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}

/**
 * A page with a side pane of its parts (admin area, settings), the content beside it. On wide screens the pane stays
 * in view while the content scrolls; on narrow ones it sits above the content.
 */
export function SidePaneLayout({ title, items, children }: { title: string; items: readonly SidePaneItem[]; children: ReactNode }) {
  return (
    <Box
      component="main"
      sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "220px minmax(0, 1fr)" }, gap: 3, p: PAGE_GUTTER, alignItems: "start" }}
    >
      <Paper component="nav" variant="outlined" aria-label={title} sx={{ position: { md: "sticky" }, top: { md: 16 } }}>
        <Typography variant="overline" component="h1" sx={{ display: "block", px: 2, pt: 1 }}>
          {title}
        </Typography>
        <List dense>
          {items.map((item) => (
            <ListItem key={item.href} disablePadding>
              <ListItemButton
                component={NextLink}
                href={item.href}
                selected={item.current}
                aria-current={item.current ? "page" : undefined}
                onClick={item.onClick}
              >
                <ListItemText primary={item.label} />
              </ListItemButton>
            </ListItem>
          ))}
        </List>
      </Paper>
      <Box sx={{ minWidth: 0 }}>{children}</Box>
    </Box>
  );
}
