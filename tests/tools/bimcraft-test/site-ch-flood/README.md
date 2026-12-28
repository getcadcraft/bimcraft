# Stored answers for the MW.1515 tests

Read live from the Swiss federal geodata service on 2026-12-24, for points round the test house near Belp (`house.mjs`):
`maps` and `maps2` = two WMS GetFeatureInfo answers from wms.geo.admin.ch (which maps hold the point), `country` = the identify answer of api3.geo.admin.ch for the national boundary.

© Data: Federal Office for the Environment FOEN and swisstopo, via the federal geodata service (free of charge, fair use, terms of geo.admin.ch). Only the answers are kept, no map pictures.

The three `.ifc` files are written by `node bin/test-bimcraft.mjs --flood-openings --write-fixtures`: the test house, the same without our property sets, and the same placed outside Switzerland.
