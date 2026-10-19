import { ArchiveIcon } from "@phosphor-icons/react/dist/csr/Archive"
import { CheckCircleIcon } from "@phosphor-icons/react/dist/csr/CheckCircle"
import { ListBulletsIcon } from "@phosphor-icons/react/dist/csr/ListBullets"
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/csr/MagnifyingGlass"
import { UploadSimpleIcon } from "@phosphor-icons/react/dist/csr/UploadSimple"
import {
  Button,
  DetailPanel,
  Field,
  Pagination,
  RecordButton,
  StatePanel,
  StatusTag,
} from "./components/ui"

export function PrimitiveShowcase() {
  return (
    <main className="showcase">
      <header className="showcase__header">
        <div>
          <p className="showcase__kicker">Design system gate</p>
          <h1>Operator primitives</h1>
          <p>Default, selected, busy, empty, and error states before product composition.</p>
        </div>
        <StatusTag tone="success">System ready</StatusTag>
      </header>

      <section className="showcase-section" aria-labelledby="buttons-heading">
        <div className="showcase-section__heading">
          <h2 id="buttons-heading">Actions and status</h2>
          <p>One primary action per region. All other actions recede.</p>
        </div>
        <div className="primitive-grid">
          <article className="primitive-card">
            <h3>Buttons</h3>
            <div className="primitive-cluster">
              <Button variant="primary">
                <UploadSimpleIcon aria-hidden="true" />
                Upload build
              </Button>
              <Button>
                <ArchiveIcon aria-hidden="true" />
                Download
              </Button>
              <Button variant="ghost">Refresh</Button>
              <Button busy>Uploading</Button>
              <Button disabled>Unavailable</Button>
            </div>
          </article>
          <article className="primitive-card">
            <h3>Status tags</h3>
            <div className="primitive-cluster">
              <StatusTag tone="success">Uploaded</StatusTag>
              <StatusTag tone="warning">No sessions</StatusTag>
              <StatusTag tone="error">Request failed</StatusTag>
              <StatusTag tone="info">Processing</StatusTag>
              <StatusTag tone="neutral">Unknown</StatusTag>
            </div>
          </article>
        </div>
      </section>

      <section className="showcase-section" aria-labelledby="fields-heading">
        <div className="showcase-section__heading">
          <h2 id="fields-heading">Fields and file input</h2>
          <p>Visible labels, direct helper text, and inline recovery.</p>
        </div>
        <div className="primitive-grid">
          <article className="primitive-card primitive-card--fields">
            <Field label="Project" htmlFor="showcase-project" helper="Scopes builds and sessions.">
              <select className="control" id="showcase-project" defaultValue="aurora">
                <option value="aurora">aurora-client</option>
                <option value="forest">forest-sim</option>
              </select>
            </Field>
            <Field label="Search records" htmlFor="showcase-search">
              <div className="input-with-icon">
                <MagnifyingGlassIcon aria-hidden="true" />
                <input
                  className="control"
                  id="showcase-search"
                  placeholder="Version, build, or commit"
                />
              </div>
            </Field>
            <Field
              label="Build ID"
              htmlFor="showcase-invalid"
              error="Use the build ID emitted by the CI job."
            >
              <input className="control control--invalid" id="showcase-invalid" defaultValue=" " />
            </Field>
          </article>
          <article className="primitive-card">
            <h3>File picker</h3>
            <label className="file-picker" htmlFor="showcase-file">
              <span className="file-picker__icon" aria-hidden="true">
                <UploadSimpleIcon />
              </span>
              <span>
                <strong>Select a build artifact</strong>
                <small>One archive, package, or executable.</small>
              </span>
              <span className="file-picker__action">Browse</span>
            </label>
            <input className="visually-hidden" id="showcase-file" type="file" />
          </article>
        </div>
      </section>

      <section className="showcase-section" aria-labelledby="records-heading">
        <div className="showcase-section__heading">
          <h2 id="records-heading">List-detail and pagination</h2>
          <p>Rows preserve scanning rhythm while the selected record keeps its context.</p>
        </div>
        <div className="list-detail showcase-list-detail">
          <section className="record-list" aria-label="Example builds">
            <RecordButton selected>
              <span className="record-identity">
                <strong>1.14.2</strong>
                <span className="mono">windows-main-8421</span>
              </span>
              <span className="record-meta mono">4f82a9c</span>
              <StatusTag tone="success">Ready</StatusTag>
            </RecordButton>
            <RecordButton>
              <span className="record-identity">
                <strong>1.14.1</strong>
                <span className="mono">macos-release-8418</span>
              </span>
              <span className="record-meta mono">60b913e</span>
              <StatusTag tone="warning">No sessions</StatusTag>
            </RecordButton>
            <Pagination
              currentPage={1}
              totalPages={3}
              totalItems={18}
              pageSize={8}
              onPageChange={() => undefined}
              label="Example build pages"
            />
          </section>
          <DetailPanel
            title="1.14.2"
            eyebrow="Build detail"
            actions={
              <Button variant="ghost">
                <ArchiveIcon aria-hidden="true" />
                Download
              </Button>
            }
          >
            <dl className="description-list">
              <div>
                <dt>Build ID</dt>
                <dd className="mono">windows-main-8421</dd>
              </div>
              <div>
                <dt>Commit</dt>
                <dd className="mono">4f82a9c</dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd className="mono">2026-10-23 08:42 UTC</dd>
              </div>
            </dl>
          </DetailPanel>
        </div>
      </section>

      <section className="showcase-section" aria-labelledby="states-heading">
        <div className="showcase-section__heading">
          <h2 id="states-heading">System states</h2>
          <p>Every state explains what happened and what the operator can do next.</p>
        </div>
        <div className="primitive-grid primitive-grid--states">
          <StatePanel
            kind="loading"
            title="Loading builds"
            message="Build records are loading."
            compact
          />
          <StatePanel
            kind="empty"
            title="No builds yet"
            message="Upload the first artifact for this project."
            action={<Button variant="primary">Upload build</Button>}
            compact
          />
          <StatePanel
            kind="error"
            title="Collector unavailable"
            message="The request to localhost:8080 failed. Check the collector, then retry."
            action={<Button>Retry</Button>}
            compact
          />
        </div>
      </section>

      <section className="showcase-section" aria-labelledby="shell-heading">
        <div className="showcase-section__heading">
          <h2 id="shell-heading">Responsive shell</h2>
          <p>The main region owns scroll; navigation and scope remain stable.</p>
        </div>
        <div className="showcase-shell-preview">
          <nav aria-label="Preview navigation">
            <strong className="showcase-brand">UTH</strong>
            <a className="showcase-nav-item showcase-nav-item--active" href="#buttons-heading">
              <ArchiveIcon aria-hidden="true" />
              Builds
            </a>
            <a className="showcase-nav-item" href="#records-heading">
              <ListBulletsIcon aria-hidden="true" />
              Session logs
            </a>
          </nav>
          <div className="showcase-shell-preview__body">
            <span className="showcase-shell-preview__crumb">aurora-client / builds</span>
            <h3>Build artifacts</h3>
            <p>Filter, inspect, and download a release without losing project context.</p>
            <div className="showcase-shell-preview__signal">
              <CheckCircleIcon aria-hidden="true" />
              Scope is visible at every width
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
