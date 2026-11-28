"use client";

import { useState } from "react";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import { revealEmail } from "@/lib/utils/obscured-email";

/**
 * A button that opens the mail app for an address the page only holds obscured (see obscureEmail). The address is
 * restored on click only, so neither the HTML nor a crawler that runs scripts sees it; afterwards it is shown next to
 * the button for copying, e.g. for webmail without a mail app.
 */
export function ObscuredEmailButton({ obscured, label }: { obscured: string; label: string }) {
  const [address, setAddress] = useState<string | null>(null);
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap" }}>
      <Button
        variant="outlined"
        size="small"
        startIcon={<EmailOutlinedIcon />}
        onClick={() => {
          const revealed = revealEmail(obscured);
          setAddress(revealed);
          window.open(`mailto:${revealed}`, "_self");
        }}
      >
        {label}
      </Button>
      {address ? (
        <Typography variant="body1" component="span" sx={{ userSelect: "all" }}>
          {address}
        </Typography>
      ) : null}
    </Stack>
  );
}
