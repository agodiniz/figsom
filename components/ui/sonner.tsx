"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CircleCheckIcon } from "@/components/icons/circle-check"
import { CircleAlertIcon, InfoIcon } from "@/components/icons/custom"
import { Spinner } from "@/components/icons/spinner"

function Toaster({ ...props }: ToasterProps) {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      icons={{
        success: <AnimatedIcon icon={CircleCheckIcon} size={16} autoplay />,
        info: <AnimatedIcon icon={InfoIcon} size={16} autoplay />,
        warning: <AnimatedIcon icon={CircleAlertIcon} size={16} autoplay />,
        error: <AnimatedIcon icon={CircleAlertIcon} size={16} autoplay />,
        loading: <Spinner size={16} />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
