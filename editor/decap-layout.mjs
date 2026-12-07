/** Version-checked render adapter for the pinned Decap 3.17.3 browser bundle.
 * Keep React ownership intact: pass controls into CollectionTop instead of moving DOM nodes.
 * Fail explicitly after a vendor update rather than silently serving a partial patch.
 */
export function decapCollectionLayout(source) {
  const controls = 'fu(xL,{viewStyle:b,onChangeViewStyle:v,sortableFields:s,onSortClick:l,sort:c,viewFilters:u,viewGroups:d,t:h,onFilterClick:f,onGroupClick:g,filter:m,group:y})';
  const replacements = [
    ['function OD({collection:e,newEntryUrl:t,t:n})', 'function OD({collection:e,newEntryUrl:t,t:n,controls:a})'],
    ['return gu(CD,{children:[gu(ED,', 'return gu(CD,{"data-editor-card-top":true,children:[gu(ED,'],
    ['o?fu(AD,{children:o}):null]})}OD.propTypes=', 'o?fu(AD,{children:o}):null,a]})}OD.propTypes='],
    [`gu(hu,{children:[fu(PD,{collection:e,newEntryUrl:_}),${controls}]})`, `fu(PD,{collection:e,newEntryUrl:_,controls:${controls}})`],
  ];
  for (const [before, after] of replacements) {
    if (source.split(before).length !== 2) throw new Error('Decap collection layout adapter needs review for the installed vendor version.');
    source = source.replace(before, after);
  }
  return source;
}
