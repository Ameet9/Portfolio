import type { Diagram } from '../../../book/types';

const diagrams: Diagram[] = [
  {
    kind: 'panels', id: 'chapter-map', figs: ['M3'], title: 'The land of storage and retrieval',
    panels: [
      { title: 'Log-structured storage', tone: 'good', lines: ['HBase, Cassandra, Riak', 'RocksDB, LevelDB', 'Lucene for search'] },
      { title: 'Land of the B-trees', tone: 'info', lines: ['MySQL, PostgreSQL, Oracle, SQL Server', 'MongoDB, Berkeley DB'] },
      { title: 'In-memory storage', lines: ['A valley between both worlds', 'Forest of secondary indexes'] },
      { title: 'Kingdom of analytics', lines: ['Column storage: Vertica, Redshift, Parquet', 'Hive, Impala, Presto, Drill', 'Star schemas, ETL'] },
    ],
    walk: ['The book’s map has transaction processing on one side and analytics on the other, joined by the "ETL highway".'],
  },
  {
    kind: 'graph', id: 'index-tradeoff', figs: [], title: 'What an index changes',
    nodes: ['w|Write|0,0|user', 'r|Read|0,1.5|user', 'd|Data file|3,0|db', 'i|Index|1.5,1.5|svc|Extra data, derived from the data file.'],
    edges: ['w>d|append|1', 'w>i|update too|2', 'r>i|where is it?|3', 'i>d|jump there|4'],
    walk: ['A write appends to the data file.', 'It must also update every index. That is the cost.', 'A read asks the index for the position.', 'Then it reads only that place and does not scan the file.'],
  },
  {
    kind: 'graph', id: 'hash-index', figs: ['3-1'], title: 'A hash map in memory points into the file',
    nodes: ['a|123456 → 0|0,0|cache|Key 123456 starts at byte 0.', 'b|42 → 64|0,1.3|cache|Key 42 starts at byte 64.', 'x|byte 0: London record|3,0|db', 'y|byte 64: San Francisco record|3,1.3|db'],
    edges: ['a>x|seek to 0|1', 'b>y|seek to 64|2'],
    groups: ['Hash map in memory|0,0,0,1.3', 'Log file on disk|3,0,3,1.3'],
    walk: ['To read key 123456, take its offset from the map and read there.', 'Key 42 begins at byte 64. One seek is enough.'],
  },
  {
    kind: 'graph', id: 'compaction', figs: ['3-2'], title: 'Compaction keeps the newest value of each key',
    nodes: ['a|mew 1078, purr 2103, purr 2104|0,0|plain', 'b|mew 1079, mew 1080, mew 1081|0,1.1|plain', 'c|purr 2105, 2106, 2107|0,2.2|plain', 'd|yawn 511, purr 2108, mew 1082|0,3.3|plain', 'p|Compaction|2.4,1.65|svc', 'o|yawn 511, mew 1082, purr 2108|4.8,1.65|good|Three records instead of twelve.'],
    edges: ['a>p||1', 'b>p||1', 'c>p||1', 'd>p||1', 'p>o|newest only|2'],
    groups: ['Segment, in order of writing|0,0,0,3.3'],
    walk: ['The segment counts how often each cat video was played. It has twelve records for three videos.', 'Only the last count of each video is kept.'],
  },
  {
    kind: 'graph', id: 'segment-merge', figs: ['3-3'], title: 'Compacting and merging two segments',
    nodes: ['a|Segment 1 (older)|0,0|db|Ends with mew 1082, purr 2108, yawn 511.', 'b|Segment 2 (newer)|0,1.6|db|Ends with mew 1087, purr 2114, scratch 252.', 'm|Merge|2.2,0.8|worker|Runs in the background.', 'o|yawn 511, scratch 252, mew 1087, purr 2114|4.4,0.8|good|The new file.'],
    edges: ['a>m||1', 'b>m||1', 'm>o|new file|2'],
    walk: ['Both segments are read. They are frozen, so nothing changes meanwhile.', 'For a key in both, the newer segment wins. Then reads switch to the new file and the old ones are deleted.'],
  },
  {
    kind: 'panels', id: 'sstable-merge', figs: ['3-4'], title: 'Merging sorted segments like mergesort',
    panels: [
      { title: 'Segment 1 (oldest)', lines: ['handbag 8786', 'handful 40308', 'handicap 65995', 'handkerchief 16324', 'handlebars 3869', 'handprinted 11150'] },
      { title: 'Segment 2', lines: ['handcuffs 2729', 'handful 42307', 'handicap 67884', 'handiwork 16912', 'handkerchief 20952', 'handprinted 15725'] },
      { title: 'Segment 3 (newest)', lines: ['handful 44662', 'handicap 70836', 'handiwork 45521', 'handlebars 3869', 'handoff 5741', 'handprinted 33632'] },
      { title: 'Merged 1, 2, 3', tone: 'good', lines: ['handbag 8786', 'handcuffs 2729', 'handful 44662', 'handicap 70836', 'handiwork 45521', 'handkerchief 20952', 'handlebars 3869', 'handoff 5741', 'handprinted 33632'] },
    ],
    walk: ['Look at the first key of each file and copy the smallest to the output.', 'If a key appears in several files, take the value from the newest one. handful becomes 44662.'],
  },
  {
    kind: 'graph', id: 'sparse-index', figs: ['3-5'], title: 'A sparse index finds "handiwork"',
    nodes: ['a|hammock → 100491|0,0|cache', 'b|handbag → 102134|0,1.1|cache', 'c|handsome → 104667|0,2.2|cache', 'd|hangout → 106812|0,3.3|cache', 'k|Block: handbag … handiwork … handprinted|3,1.1|db|Compressed on disk. The scan starts here.', 'n|Next block: handsome …|3,2.2|db'],
    edges: ['b>k|jump here|1', 'c>n|stop here|2'],
    groups: ['Sparse index in memory|0,0,0,3.3', 'SSTable on disk|3,1.1,3,2.2'],
    walk: ['"handiwork" is not in the index, but it sorts after "handbag". Jump there and scan.', 'It sorts before "handsome", so the scan never goes further than that.'],
  },
  {
    kind: 'graph', id: 'lsm-flow', figs: [], title: 'How an LSM-tree writes',
    nodes: ['w|Write|0,0.8|user', 'l|Log|1.8,1.8|store|Unsorted. Only used to rebuild the memtable after a crash.', 'm|Memtable|1.8,0|cache|A balanced tree in memory, sorted by key.', 's|New SSTable|3.8,0|db', 'o|Older SSTables|3.8,1.8|db', 'c|Merged SSTable|5.8,0.9|good'],
    edges: ['w>l|append|1', 'w>m|insert|2', 'm>s|flush when full|3', 's>c|compact|4', 'o>c|compact|4'],
    walk: ['Append the write to the log, so a crash loses nothing.', 'Insert it into the memtable.', 'When the memtable is a few megabytes big, write it to disk as a sorted file.', 'In the background, merge files and drop old values.'],
  },
  { kind: 'widget', widget: 'lsm', id: 'lsm-try', figs: [], title: 'Try it: a tiny LSM-tree', walk: ['Write until the memtable is full, read old and missing keys, delete one, and then compact.'] },
  {
    kind: 'graph', id: 'btree-lookup', figs: ['3-6'], title: 'Looking up key 251',
    nodes: ['r|100 · 200 · 300 · 400 · 500|2.4,0|svc|Root page. Six references between and around five keys.', 'a|111 · 135 · 152 · 169 · 190|0.8,1.4|plain|Keys from 100 to 199.', 'b|210 · 230 · 250 · 270 · 290|3.2,1.4|svc|Keys from 200 to 299.', 'z|300 and above|5.4,1.4|plain', 'c|210 to 229|1.6,2.8|plain', 'd|250 · 251 · 252 · 253 · 254|3.6,2.8|good|Leaf page with the values.', 'e|270 to 299|5.4,2.8|plain'],
    edges: ['r-a||', 'r>b|200 ≤ key < 300|1', 'r-z||', 'b-c||', 'b>d|250 ≤ key < 270|2', 'b-e||'],
    walk: ['251 lies between 200 and 300, so follow that reference.', 'In the next page it lies between 250 and 270. The leaf page has key 251 and its value.'],
  },
  {
    kind: 'graph', id: 'btree-split', figs: ['3-7'], title: 'Adding key 334 splits a full page',
    nodes: ['p|310 · 333 · 345|0.5,0|svc|Parent page with spare space.', 'f|333 · 335 · 337 · 340 · 342|0.5,1.5|bad|Full. 334 does not fit.', 'q|310 · 333 · 337 · 345|4,0|svc|337 was added as a new border.', 'g|333 · 334 · 335|3,1.5|good', 'h|337 · 340 · 342|5,1.5|good'],
    edges: ['p>f|333 ≤ key < 345|1', 'q>g|333 to 336|2', 'q>h|337 to 344|2'],
    groups: ['Before|0.5,0,0.5,1.5', 'After|3,0,5,1.5'],
    walk: ['Key 334 belongs in the page for 333 to 345, which is full.', 'The page is split into two half-full pages, and the parent gets the new border 337.'],
  },
  {
    kind: 'panels', id: 'btree-vs-lsm-panels', figs: [], title: 'B-tree and LSM-tree side by side',
    panels: [
      { title: 'LSM-tree', tone: 'good', lines: ['Fast, sequential writes', 'Compact files', 'Compaction can disturb requests', 'Several copies of a key'] },
      { title: 'B-tree', tone: 'info', lines: ['Fast, predictable reads', 'Each key in one place', 'Good for range locks', 'Writes whole pages, and a log'] },
    ],
    walk: ['These are tendencies. Measure with your own workload.'],
  },
  {
    kind: 'graph', id: 'index-storage', figs: [], title: 'Three ways to store the row',
    nodes: ['a|Index|0,0|svc', 'h|Heap file|2,0|db|Rows in no particular order.', 'b|Clustered index|0,1.4|good|The complete row is inside the index.', 'c|Covering index|0,2.8|cache|Holds some extra columns.', 'i|Heap file|2,2.8|db'],
    edges: ['a>h|extra hop|1', 'c~i|only if more is needed|3'],
    walk: ['Plain index: find the reference, then read the row from the heap.', 'Clustered index: the row is already there.', 'Covering index: some queries never touch the heap.'],
  },
  {
    kind: 'graph', id: 'etl', figs: ['3-8'], title: 'ETL into a data warehouse',
    nodes: ['a|Customer|0,0|user', 'b|Warehouse worker|2,0|user', 'c|Truck driver|4,0|user', 'd|Shop site|0,1.1|svc', 'e|Stock app|2,1.1|svc', 'f|Route planner|4,1.1|svc', 'g|Sales DB|0,2.2|db', 'h|Inventory DB|2,2.2|db', 'i|Geo DB|4,2.2|db', 't|Transform|2,3.5|worker|Clean the data and bring it into a schema for analysis.', 'w|Data warehouse|2,4.8|store', 'u|Business analyst|4,4.8|user'],
    edges: ['a>d||1', 'b>e||1', 'c>f||1', 'd>g||1', 'e>h||1', 'f>i||1', 'g>t|extract|2', 'h>t|extract|2', 'i>t|extract|2', 't>w|load|3', 'u>w|query|4'],
    walk: ['Each OLTP system serves its own users with its own database.', 'Data is extracted, by regular dumps or as a stream.', 'It is transformed and loaded into the warehouse.', 'Analysts query the warehouse and never touch the OLTP systems.'],
  },
  {
    kind: 'schema', id: 'star-schema', figs: ['3-9'], title: 'Star schema of a grocery chain',
    tables: [
      { name: 'fact_sales', fields: ['date_key: ref', 'product_sk: ref', 'store_sk: ref', 'promotion_sk: ref', 'customer_sk: ref', 'quantity: 1', 'net_price: 2.49', 'discount_price: 2.49'] },
      { name: 'dim_date', fields: ['*date_key: 140102', 'year, month, day: 2014 jan 2', 'weekday: thu', 'is_holiday: no'] },
      { name: 'dim_product', fields: ['*product_sk: 30', 'sku: OK4012', 'description: Bananas', 'brand: Freshmax', 'category: Fresh fruit'] },
      { name: 'dim_store', fields: ['*store_sk: 1', 'state: WA', 'city: Seattle'] },
      { name: 'dim_customer', fields: ['*customer_sk: 190', 'name: Alice', 'date_of_birth: 1979-03-29'] },
      { name: 'dim_promotion', fields: ['*promotion_sk: 18', 'name: New Year sale', 'ad_type: Poster', 'coupon_type: NULL'] },
    ],
    relations: ['Each row of fact_sales is one product in one purchase', 'Keys in the fact table point to the dimension tables', 'promotion and customer may be NULL'],
    walk: ['Draw the fact table in the middle and the dimensions around it, and it looks like a star.'],
  },
  {
    kind: 'panels', id: 'row-vs-column', figs: ['3-10'], title: 'The same four sales by row and by column',
    panels: [
      { title: 'By row', lines: ['140102, 69, store 4, qty 1, 13.99', '140102, 69, store 5, qty 3, 14.99', '140102, 74, store 3, qty 5, 0.99', '140103, 31, store 2, qty 1, 2.49'] },
      { title: 'By column', tone: 'good', lines: ['date: 140102, 140102, 140102, 140103', 'product: 69, 69, 74, 31', 'store: 4, 5, 3, 2', 'quantity: 1, 3, 5, 1', 'price: 13.99, 14.99, 0.99, 2.49'] },
    ],
    walk: ['To add up the quantity, a row store reads everything. A column store reads one line.', 'The third entry of every column belongs to the third sale.'],
  },
  {
    kind: 'panels', id: 'bitmap', figs: ['3-11'], title: 'Bitmaps for a product column with 18 rows',
    panels: [
      { title: 'Column values', lines: ['69 69 69 69 74 31 31 31 31 29 30 30 31 31 31 68 69 69'] },
      { title: 'One bitmap per value', tone: 'info', lines: ['29: 000000000100000000', '30: 000000000011000000', '31: 000001111000111000', '68: 000000000000000100', '69: 111100000000000011', '74: 000010000000000000'] },
      { title: 'Run-length encoded', tone: 'good', lines: ['29: 9 zeros, 1 one', '30: 10 zeros, 2 ones', '31: 5 zeros, 4 ones, 3 zeros, 3 ones', '68: 15 zeros, 1 one', '69: 0 zeros, 4 ones, 12 zeros, 2 ones', '74: 4 zeros, 1 one'] },
    ],
    walk: ['Each bitmap has one bit per row.', 'Long runs of zeros and ones are stored as counts. The rest is zeros.'],
  },
  {
    kind: 'panels', id: 'data-cube', figs: ['3-12'], title: 'A two-dimensional data cube: net price by date and product',
    panels: [
      { title: '1 Jan (140101)', lines: ['product 32: 149.60', 'product 33: 31.01', 'product 34: 84.58', 'product 35: 28.18', 'all products: 40710.53'] },
      { title: '2 Jan (140102)', lines: ['product 32: 132.18', 'product 33: 19.78', 'product 34: 82.91', 'product 35: 10.96', 'all products: 73091.28'] },
      { title: '3 Jan (140103)', lines: ['product 32: 196.75', 'product 33: 0.00', 'product 34: 12.52', 'product 35: 64.67', 'all products: 54688.10'] },
      { title: 'All dates', tone: 'good', lines: ['product 32: 14967.09', 'product 33: 5910.43', 'product 34: 7328.85', 'product 35: 6885.39'] },
    ],
    walk: ['Each cell is the sum for one date and one product.', 'Adding along one side gives totals without the other dimension. The totals include dates and products not shown here.'],
  },
];

export default diagrams;
