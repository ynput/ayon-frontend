import { forwardRef, lazy, Suspense } from 'react'

// ARC's date fields import react-datepicker (with its own date-fns) for a picker that only date
// fields show. The build points that import here (vite-plugins/redirectImports.ts), so the picker
// loads the first time one renders instead of with the start up bundle.
const DatePicker = lazy(() => import('react-datepicker'))

const LazyDatePicker = forwardRef<unknown, any>((props, ref) => (
  <Suspense
    fallback={
      <input
        className={props.className}
        placeholder={props.placeholderText}
        disabled={props.disabled}
        readOnly
      />
    }
  >
    <DatePicker {...props} ref={ref} />
  </Suspense>
))
LazyDatePicker.displayName = 'LazyDatePicker'

export default LazyDatePicker
