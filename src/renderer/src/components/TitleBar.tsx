import { Logo } from './Logo'

export function TitleBar(): JSX.Element {
  return (
    <div className="titlebar">
      <Logo size="sm" className="titlebar-logo" />
    </div>
  )
}
