import { Component, type ReactNode } from 'react'

type Props = { onError: () => void; children: ReactNode }

/** กันส่วนที่พังได้เอง เช่น เครื่องไม่มี WebGL ไม่ให้ทั้งหน้าพังตาม */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override componentDidCatch() {
    this.props.onError()
  }

  override render() {
    return this.state.failed ? null : this.props.children
  }
}
