import { ArrowLeftIcon } from "@phosphor-icons/react/dist/csr/ArrowLeft"
import { ArrowRightIcon } from "@phosphor-icons/react/dist/csr/ArrowRight"
import { CheckCircleIcon } from "@phosphor-icons/react/dist/csr/CheckCircle"
import { InfoIcon } from "@phosphor-icons/react/dist/csr/Info"
import { SpinnerGapIcon } from "@phosphor-icons/react/dist/csr/SpinnerGap"
import { WarningCircleIcon } from "@phosphor-icons/react/dist/csr/WarningCircle"
import type { ComponentPropsWithoutRef, ReactNode } from "react"

type ButtonVariant = "primary" | "secondary" | "ghost"
type ButtonSize = "default" | "icon"

export type ButtonProps = Omit<ComponentPropsWithoutRef<"button">, "className"> & {
  readonly variant?: ButtonVariant
  readonly size?: ButtonSize
  readonly busy?: boolean
  readonly className?: string
}

export type FieldProps = {
  readonly label: string
  readonly htmlFor: string
  readonly helper?: string
  readonly error?: string
  readonly className?: string
  readonly children: ReactNode
}

export type StatusTone = "success" | "warning" | "error" | "info" | "neutral"

export type StatusTagProps = {
  readonly tone: StatusTone
  readonly children: ReactNode
}

export type RecordButtonProps = Omit<ComponentPropsWithoutRef<"button">, "className"> & {
  readonly selected?: boolean
  readonly className?: string
}

export type StatePanelKind = "initial" | "loading" | "empty" | "error"

export type StatePanelProps = {
  readonly kind: StatePanelKind
  readonly title: string
  readonly message: string
  readonly action?: ReactNode
  readonly compact?: boolean
}

export type PaginationProps = {
  readonly currentPage: number
  readonly totalPages: number
  readonly totalItems: number
  readonly pageSize: number
  readonly onPageChange: (page: number) => void
  readonly label: string
}

export type DetailPanelProps = {
  readonly title: string
  readonly eyebrow?: string
  readonly actions?: ReactNode
  readonly children: ReactNode
  readonly className?: string
}

export function joinClassNames(...classNames: readonly (string | false | undefined)[]): string {
  return classNames
    .filter((className): className is string => typeof className === "string")
    .join(" ")
}

export function Button({
  variant = "secondary",
  size = "default",
  busy = false,
  className,
  children,
  disabled,
  ...buttonProps
}: ButtonProps) {
  return (
    <button
      type="button"
      className={joinClassNames(
        "button",
        `button--${variant}`,
        size === "icon" && "button--icon",
        className,
      )}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...buttonProps}
    >
      {busy ? <SpinnerGapIcon className="button__spinner" aria-hidden="true" /> : null}
      <span className={joinClassNames(size === "icon" && "visually-hidden")}>{children}</span>
    </button>
  )
}

export function Field({ label, htmlFor, helper, error, className, children }: FieldProps) {
  const descriptionId = helper || error ? `${htmlFor}-description` : undefined

  return (
    <div className={joinClassNames("field", className)}>
      <label className="field__label" htmlFor={htmlFor}>
        {label}
      </label>
      <div aria-describedby={descriptionId}>{children}</div>
      {error ? (
        <p className="field__message field__message--error" id={descriptionId} role="alert">
          {error}
        </p>
      ) : helper ? (
        <p className="field__message" id={descriptionId}>
          {helper}
        </p>
      ) : null}
    </div>
  )
}

export function StatusTag({ tone, children }: StatusTagProps) {
  const Icon =
    tone === "error" ? WarningCircleIcon : tone === "success" ? CheckCircleIcon : InfoIcon

  return (
    <span className={`status-tag status-tag--${tone}`}>
      <Icon aria-hidden="true" />
      {children}
    </span>
  )
}

export function RecordButton({
  selected = false,
  className,
  children,
  ...buttonProps
}: RecordButtonProps) {
  return (
    <button
      type="button"
      className={joinClassNames("record-button", selected && "record-button--selected", className)}
      aria-pressed={selected}
      {...buttonProps}
    >
      <span className="record-button__content">{children}</span>
      {selected ? <CheckCircleIcon className="record-button__check" aria-hidden="true" /> : null}
    </button>
  )
}

export function StatePanel({ kind, title, message, action, compact = false }: StatePanelProps) {
  if (kind === "loading") {
    return (
      <section
        className={joinClassNames("state-panel", compact && "state-panel--compact")}
        aria-label={title}
        aria-busy="true"
      >
        <div className="skeleton skeleton--short" />
        <div className="skeleton skeleton--wide" />
        <div className="skeleton skeleton--medium" />
        <span className="visually-hidden">{message}</span>
      </section>
    )
  }

  return (
    <section
      className={joinClassNames("state-panel", compact && "state-panel--compact")}
      role={kind === "error" ? "alert" : undefined}
    >
      <div className={`state-panel__icon state-panel__icon--${kind}`} aria-hidden="true">
        {kind === "error" ? <WarningCircleIcon /> : <InfoIcon />}
      </div>
      <h3>{title}</h3>
      <p>{message}</p>
      {action ? <div className="state-panel__action">{action}</div> : null}
    </section>
  )
}

export function Pagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  label,
}: PaginationProps) {
  const firstItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const lastItem = Math.min(currentPage * pageSize, totalItems)

  return (
    <nav className="pagination" aria-label={label}>
      <p className="pagination__range">
        {firstItem}-{lastItem} of {totalItems}
      </p>
      <div className="pagination__controls">
        <Button
          variant="ghost"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
        >
          <ArrowLeftIcon aria-hidden="true" />
          Previous
        </Button>
        <span className="pagination__page" aria-live="polite">
          Page {currentPage} of {Math.max(totalPages, 1)}
        </span>
        <Button
          variant="ghost"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
        >
          Next
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      </div>
    </nav>
  )
}

export function DetailPanel({ title, eyebrow, actions, children, className }: DetailPanelProps) {
  return (
    <aside className={joinClassNames("detail-panel", className)} aria-label={`${title} details`}>
      <div className="detail-panel__header">
        <div>
          {eyebrow ? <p className="detail-panel__eyebrow">{eyebrow}</p> : null}
          <h2 tabIndex={-1}>{title}</h2>
        </div>
        {actions ? <div className="detail-panel__actions">{actions}</div> : null}
      </div>
      {children}
    </aside>
  )
}
