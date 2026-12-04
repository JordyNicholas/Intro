# Applications workspace

The first Ink & Signal slice changes the shared studio navigation and the Applications list, not the Fit or Draft workflow. The sidebar keeps its navy surface in Light and deeper ink in Dark. A narrow window opens Browse as one themed drawer. Geist and Libre Baskerville are self-hosted with the included SIL OFL notices; the rest of the studio and document exports keep their current type and palettes.

Quick search matches company or position. Advanced filters combine company, position, and local calendar dates for creation or last activity. Clear closes the panel and preserves search and status. Sorting and committed filters reset to page one; default is 20, with 10 and 50 as the other choices. Opening an application is one native link across the row. Back restores search, filters, sort, page, focus, and scroll without putting search terms in URLs or persistent storage.

The list shows stored draft state, including **Draft ready** when generation has succeeded. **Fit map ready** reflects the existing computed map status, not completed review under the new gate. The list does not infer export or submission: a persisted export outcome and the revised Fit review gate belong to later work.

Results are a projection of the existing local store, sliced before rendering; filter, sort, and page changes do not reread storage. Initial entry still parses the full local store. No API or storage migration is introduced, and browser checks do not establish installed WebView performance.

The existing component snapshot harness retains the prior navigation specimen as a reference. The production sidebar and Browse drawer are covered separately by the Applications browser tests.
