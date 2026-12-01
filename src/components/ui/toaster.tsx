import { Toast, ToastAction, ToastClose, ToastDescription, ToastRegion, ToastTitle } from "@ui-sdk/react/toast"
import { X } from "lucide-react"

import { useI18n } from "@/i18n/i18n-provider"

export { toast } from "@ui-sdk/react/toast"

/** The app's single toast stack, bottom right (above the tab bar on phones). */
function Toaster() {
  const { t } = useI18n()
  return (
    <ToastRegion
      side="bottom"
      align="end"
      maxVisible={3}
      pendingAnnouncement={t("toast.pending")}
      className="toaster fixed right-4 bottom-[calc(72px+env(safe-area-inset-bottom))] z-[60] w-[min(360px,calc(100vw-32px))] sm:bottom-4"
    >
      {(item) => (
        <Toast className="flex items-center gap-3 rounded-xl border border-border bg-popover py-2.5 pr-2 pl-4 text-sm text-popover-foreground shadow-[0_8px_24px_-12px_rgba(9,9,11,0.35)]">
          <div className="min-w-0 flex-1">
            <ToastTitle className="font-medium" />
            <ToastDescription className="text-[13px] text-muted-foreground" />
          </div>
          {item.action && (
            <ToastAction className="h-8 shrink-0 rounded-md px-2.5 text-[13px] font-medium text-primary outline-none hover:bg-brand-soft focus-visible:ring-3 focus-visible:ring-ring/50 data-pending:opacity-60 dark:text-brand-soft-foreground" />
          )}
          <ToastClose
            aria-label={t("toast.close")}
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <X aria-hidden="true" className="size-4" />
          </ToastClose>
        </Toast>
      )}
    </ToastRegion>
  )
}

export { Toaster }
