// Draw the atlas from OpenMapTiles geometry in Leaflet's coordinate system.
async function addDispatchAtlas(map) {
  const p = window.protomapsL;
  const metadata = await fetch('https://tiles.openfreemap.org/planet', {
    signal: AbortSignal.timeout(10000)
  });
  if (!metadata.ok || !p) throw new Error('Vector atlas unavailable');
  const source = await metadata.json();
  const byClass = (...classes) => (_, feature) => classes.includes(feature.props.class);
  const polygon = (dataLayer, fill, filter, minzoom = 0) => ({
    dataLayer, filter, minzoom, symbolizer: new p.PolygonSymbolizer({fill})
  });
  const stroke = (dataLayer, color, width, filter, minzoom = 0) => ({
    dataLayer, filter, minzoom,
    symbolizer: new p.LineSymbolizer({color, width, lineCap:'round', lineJoin:'round'})
  });
  const paintRules = [
    polygon('landuse', '#bfc4d0'),
    polygon('landuse', '#aeb7c8', byClass('industrial','railway','commercial')),
    polygon('landcover', '#98bcae', byClass('grass','farmland','meadow','wetland')),
    polygon('park', '#85b5a1'),
    polygon('landcover', '#79aa98', byClass('wood','forest')),
    polygon('landcover', '#e7d7ae', byClass('sand','beach')),
    polygon('water', '#44a9bf'),
    stroke('waterway', '#44a9bf', z => Math.min(12, 1.5 * 2 ** ((z-12)/2))),
    polygon('aeroway', '#a8b1c0', (_, f) => f.geomType === 3),
    polygon('building', '#98a7bd', undefined, 14),
    polygon('transportation', '#e3e3e7', (_, f) => f.geomType === 3, 13)
  ];
  const tiers = [
    {classes:['path','track'], color:'#dededb', width:1.2, min:15},
    {classes:['service'], color:'#e9e9eb', width:1.7, min:14},
    {classes:['minor','residential','unclassified','living_street'], color:'#f4f2ef', width:3.4, min:11},
    {classes:['tertiary','secondary'], color:'#f5f2e7', width:5, min:8},
    {classes:['primary','trunk','motorway'], color:'#f3e2a7', width:6.6, min:4}
  ];
  // Bridges pass over surface streets. Tunnels sit beneath both.
  for (const level of ['tunnel','surface','bridge']) {
    for (const casing of [true,false]) {
      for (const tier of tiers) {
        const filter = (_, f) => f.geomType === 2 && tier.classes.includes(f.props.class) &&
          (level === 'surface' ? !['bridge','tunnel'].includes(f.props.brunnel) : level === f.props.brunnel);
        const width = z => Math.min(35, Math.max(.65,tier.width*2**((z-14)*.43))) + (casing?1.4:0);
        paintRules.push(stroke('transportation',casing?'#a7acbb':level==='tunnel'?'#d4d5db':tier.color,width,filter,tier.min));
      }
    }
  }
  paintRules.push(stroke('transportation','#8895a7',z=>z<15?1:1.7,byClass('rail','transit'),12));
  const labelProps=['name:en','name'];
  const labelRules=[
    {dataLayer:'place',filter:byClass('continent','country'),maxzoom:5,symbolizer:new p.CenteredTextSymbolizer({
      labelProps,font:'bold 16px system-ui',fill:'#fff',stroke:'#495367',width:2})},
    {dataLayer:'place',filter:(z,f)=>z>=9?['city','town','village','suburb','neighbourhood'].includes(f.props.class):['state','city'].includes(f.props.class),minzoom:4,
      symbolizer:new p.CenteredTextSymbolizer({labelProps,font:z=>z>=12?'bold 17px system-ui':'bold 14px system-ui',fill:'#fbfbfd',stroke:'#485569',width:2})},
    {dataLayer:'transportation_name',minzoom:14,filter:(z,f)=>z>=16||['motorway','trunk','primary','secondary','tertiary'].includes(f.props.class),
      symbolizer:new p.LineLabelSymbolizer({labelProps,font:'600 11px system-ui',fill:'#535d71',stroke:'#f4f3ec',width:2,repeatDistance:400})},
    {dataLayer:'water_name',minzoom:10,filter:(_,f)=>f.geomType===1,symbolizer:new p.CenteredTextSymbolizer({
      labelProps,font:'italic 13px system-ui',fill:'#215f75',stroke:'#a5d6df',width:1})}
  ];
  const layer=p.leafletLayer({url:source.tiles[0],maxDataZoom:source.maxzoom,levelDiff:0,maxZoom:19,
    backgroundColor:'#c6cad5',paintRules,labelRules,
    attribution:'<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  });
  // Verify the first vector tile before selecting this basemap. The renderer caches it.
  const z=map.getZoom(), center=map.project(map.getCenter(),z).divideBy(256).floor();
  await Promise.race([layer.views.get('').getDisplayTile({x:center.x,y:center.y,z}),
    new Promise((_,reject)=>setTimeout(()=>reject(new Error('Vector tile timed out')),12000))]);
  layer.addTo(map);
}
