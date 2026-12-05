# Speers Road site survey

This snapshot covers 850 × 560 metres around Speers Road west of Kerr Street. Coordinates are metre offsets from E 606025, N 4811260, NAD83 / UTM 17N. North is negative scene Z. The 96-cell scenario editor is an illustrative district with its own stored plans. Real building identifiers are municipal footprint FIDs.

## Municipal geography

Town of Oakville GIS, retrieved December 2026. ArcGIS envelope query in EPSG:26917, from (605600, 4810980) to (606450, 4811540).

- [Building footprints](https://services5.arcgis.com/QJebCdoMf4PF8fJP/arcgis/rest/services/Building_Footprints/FeatureServer/0) supplies polygons and footprint area. The snapshot retains 196 buildings whose bounding-box centers fall within the study window.
- [Buildings3D](https://services5.arcgis.com/QJebCdoMf4PF8fJP/arcgis/rest/services/Buildings3D/FeatureServer/0) supplies Z extents. Maximum minus minimum Z is used when the best matching horizontal envelope overlaps by at least 0.78 intersection over union and height lies between 2 and 140 m. 111 buildings match. The remaining 85 use a clearly identified 6 m extrusion. Roof form is generalized.
- [Contours](https://services5.arcgis.com/QJebCdoMf4PF8fJP/arcgis/rest/services/Contours/FeatureServer/0) supplies elevation in metres. A 44 × 29 terrain grid interpolates eight nearby contour vertices using inverse squared distance. Range in the snapshot is 83.7–110.1 m.
- [Road Segments](https://maps.oakville.ca/oakgis/rest/services/SBS/Road_Segments/FeatureServer/21) and [railroads](https://services5.arcgis.com/QJebCdoMf4PF8fJP/arcgis/rest/services/Railroads/FeatureServer/0) supply centerlines. Drawn widths are cartographic.
- [Municipal tree inventory](https://maps.oakville.ca/oakgis/rest/services/PGIS_BULK/Parks_Tree_Forestry/FeatureServer/0) contributes 152 records with EXISTING status. Tree symbols use generalized inventory height and crown width. Private tree coverage may be incomplete.

## Historical temperatures

Environment and Climate Change Canada, [Climate Daily observations](https://api.weather.gc.ca/collections/climate-daily/items?CLIMATE_IDENTIFIER=6155750&datetime=2022-01-01/2022-12-31&limit=500&f=json), Oakville TWN station 6155750. For each year 2013–2022, take the arithmetic mean of the daily MEAN_TEMPERATURE values in each complete calendar month. Average the available complete monthly means across years with equal weights. The UI shows the number of qualifying years for each month and the corresponding 2022 monthly mean. These station values represent historical regional air temperatures. Surface heat, live weather and forecasts are separate quantities.

## Rendering and screening

The local Three.js r175 ES module includes OrbitControls and carries the accompanying MIT license. All runtime map assets are bundled. Roof screening samples points within the actual outline, including holes, against higher buildings along a solar-noon ray for the selected month. Ranked area assumes a flat roof and clear sky. Rendered trees provide landscape context; the screening calculation considers building obstruction only.
