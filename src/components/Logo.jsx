// Text wordmark in the brand's own treatment: dark "CSG", gradient "Advisory".
export default function Logo({ size = 22 }) {
  return (
    <span className="logo" style={{ fontSize: size }}>
      <span className="logo-csg">CSG</span> <span className="grad-text">Advisory</span>
    </span>
  )
}
