"use client";

import { useState } from "react";
import Cropper from "react-easy-crop";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import ZoomOutIcon from "@mui/icons-material/ZoomOut";
import { AppDialog } from "@/components/app-dialog/AppDialog";
import type { CropArea } from "@/components/settings/crop-image";
import { useI18n } from "@/i18n/provider";

const MAX_ZOOM = 4;

/**
 * Choose the part of a picture to show: drag it inside the round frame, zoom with the slider, the mouse wheel or
 * two fingers. Hands the chosen square (in pixels of the original) to `onSave`.
 */
export function AvatarCropDialog({
  src,
  saving,
  onCancel,
  onSave,
}: {
  /** An object URL of the chosen file; null closes the dialog. */
  src: string | null;
  saving: boolean;
  onCancel: () => void;
  onSave: (area: CropArea) => void;
}) {
  const { t } = useI18n();
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<CropArea | null>(null);

  return (
    <AppDialog
      open={src !== null}
      onClose={onCancel}
      title={t("settings.cropTitle")}
      actions={
        <>
          <Button onClick={onCancel}>{t("confirm.cancel")}</Button>
          <Button variant="contained" disabled={!area || saving} onClick={() => area && onSave(area)}>
            {t("settings.cropSave")}
          </Button>
        </>
      }
    >
      <Box sx={{ position: "relative", height: { xs: 280, sm: 340 }, bgcolor: "grey.900", borderRadius: 1, overflow: "hidden" }}>
        {src ? (
          <Cropper
            image={src}
            crop={crop}
            zoom={zoom}
            maxZoom={MAX_ZOOM}
            aspect={1}
            cropShape="round"
            showGrid={false}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_area, pixels) => setArea(pixels)}
          />
        ) : null}
      </Box>
      <Stack direction="row" spacing={2} sx={{ alignItems: "center", mt: 2 }}>
        <ZoomOutIcon aria-hidden color="action" />
        <Slider
          value={zoom}
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          aria-label={t("settings.cropZoom")}
          onChange={(_event, value) => setZoom(value as number)}
        />
        <ZoomInIcon aria-hidden color="action" />
      </Stack>
    </AppDialog>
  );
}
