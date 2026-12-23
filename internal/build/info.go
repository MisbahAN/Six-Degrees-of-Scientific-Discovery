package build

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"sync"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/wikidata"
)

// Info is what Wikidata says about one node.
type Info struct {
	Label        string
	Description  string
	Human        bool
	Astronomical bool
	Year         int16
}

// infoQuery asks for labels and kinds of up to a few hundred ids at once.
// Q6999 is "astronomical object"; Q5 is "human".
func infoQuery(ids []string) string {
	var values strings.Builder
	for _, id := range ids {
		values.WriteString(" wd:" + id)
	}
	return `SELECT ?x ?label ?desc ?human ?astro ?year WHERE {
  VALUES ?x {` + values.String() + ` }
  OPTIONAL { ?x rdfs:label ?label FILTER(LANG(?label) = "en") }
  OPTIONAL { ?x schema:description ?desc FILTER(LANG(?desc) = "en") }
  BIND(EXISTS { ?x wdt:P31 wd:Q5 } AS ?human)
  BIND(EXISTS { ?x wdt:P31/wdt:P279* wd:Q6999 } AS ?astro)
  OPTIONAL { ?x wdt:P575 ?found }
  OPTIONAL { ?x wdt:P569 ?born }
  OPTIONAL { ?x wdt:P571 ?inception }
  OPTIONAL { ?x wdt:P577 ?published }
  BIND(YEAR(COALESCE(?found, ?born, ?inception, ?published)) AS ?year)
}`
}

// labelQuery is the fallback for items with the same name in every language:
// Wikidata stores their name under the "mul" tag, not "en".
func labelQuery(ids []string) string {
	var values strings.Builder
	for _, id := range ids {
		values.WriteString(" wd:" + id)
	}
	return `SELECT ?x ?label WHERE {
  VALUES ?x {` + values.String() + ` }
  ?x rdfs:label ?label FILTER(LANG(?label) = "mul")
}`
}

// FetchInfo looks up every id in batches, with workers running at once. Ids that
// come back without an English label get a second lookup for a "mul" label.
func FetchInfo(ctx context.Context, client *wikidata.Client, ids []string, batchSize, workers int) (map[string]Info, error) {
	idToInfo := make(map[string]Info, len(ids))
	if err := fetchBatches(ctx, client, ids, batchSize, workers, infoQuery, idToInfo); err != nil {
		return nil, err
	}
	var unlabeled []string
	for _, id := range ids {
		if idToInfo[id].Label == "" {
			unlabeled = append(unlabeled, id)
		}
	}
	if err := fetchBatches(ctx, client, unlabeled, batchSize, workers, labelQuery, idToInfo); err != nil {
		return nil, err
	}
	return idToInfo, nil
}

func fetchBatches(ctx context.Context, client *wikidata.Client, ids []string, batchSize, workers int, query func([]string) string, idToInfo map[string]Info) error {
	var batches [][]string
	for start := 0; start < len(ids); start += batchSize {
		batches = append(batches, ids[start:min(start+batchSize, len(ids))])
	}
	var mu sync.Mutex
	return wikidata.Each(ctx, workers, batches, func(ctx context.Context, batch []string) error {
		rows, err := client.Query(ctx, query(batch))
		if err != nil {
			return fmt.Errorf("info batch starting %s: %w", batch[0], err)
		}
		mu.Lock()
		defer mu.Unlock()
		for _, row := range rows {
			id := wikidata.EntityID(row["x"])
			info := idToInfo[id]
			mergeRow(&info, row)
			idToInfo[id] = info
		}
		return nil
	})
}

// mergeRow folds one row into info. A node can come back on several rows when
// it has several dates, so the first value found for each field wins.
func mergeRow(info *Info, row wikidata.Row) {
	if info.Label == "" {
		info.Label = row["label"]
	}
	if info.Description == "" {
		info.Description = row["desc"]
	}
	info.Human = info.Human || row["human"] == "true"
	info.Astronomical = info.Astronomical || row["astro"] == "true"
	if info.Year == 0 {
		if year, err := strconv.ParseInt(row["year"], 10, 16); err == nil {
			info.Year = int16(year)
		}
	}
}
