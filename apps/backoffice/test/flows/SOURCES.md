# Flow test vectors

Copies of `testdata/flows/{valid,invalid}` (flows with the goldens the Go validator is held to) and of
the bootstrap flows `engine/flows/*.yaml` (here in `bundle/`) of `opendatahub-catalog`, commit
`93f0094939e31064fffcd229b932519402730233`. The flowdoc tests check the TypeScript reading of a flow against them; update
the copies when the Go side changes them.
