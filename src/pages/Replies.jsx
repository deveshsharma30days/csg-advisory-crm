import { Empty } from '../components/ui.jsx'

// Part 1 of the client-replies feature is the unread badge only. This is the
// page the badge opens; the list of replies itself is built in a later part.
export default function Replies() {
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Client replies</h1>
          <p className="crumbs">Replies clients sent back to the emails we sent them.</p>
        </div>
      </header>
      <section className="card">
        <Empty>The list of replies will appear here. This screen is being built.</Empty>
      </section>
    </>
  )
}
