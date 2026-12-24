/**
 * pages — the plan's DESIGNED public pages as data: ONE spec per page (`orchestrator/pagespec.py`), generated
 * from plan + structure. Its parts are in the plural (sources with their role, creates, selections,
 * counters, previews, extras); `src/config/entries.ts` and `src/config/lists.ts` are VIEWS of it.
 */
import type { PageSpec } from '@/lib/journey/pageSpec';

/** slug → the page's spec. Empty when the plan has no designed page shape. */
export const PAGES: Record<string, PageSpec> = {
  "mietanfrage": {
    "slug": "mietanfrage",
    "shape": "entry",
    "frame": {
      "link": null
    },
    "sources": [
      {
        "role": "subject",
        "entity": "geraete",
        "parentRef": null,
        "mode": "all",
        "conditions": [
          {
            "field": "zustand",
            "value": "einsatzbereit"
          }
        ],
        "maxRecords": 200,
        "title": "bezeichnung",
        "body": [
          "kategorie",
          "tagespreis"
        ],
        "scopedByDoor": false,
        "onePage": true
      }
    ],
    "creates": [
      {
        "role": "parent",
        "entity": "kunden",
        "fields": [
          {
            "key": "email",
            "required": false
          },
          {
            "key": "firma",
            "required": true
          },
          {
            "key": "telefon",
            "required": false
          },
          {
            "key": "ansprechpartner_vorname",
            "required": true
          },
          {
            "key": "ansprechpartner_nachname",
            "required": true
          }
        ],
        "systemFields": [],
        "deviceFields": [],
        "keyField": null,
        "ref": "kunde"
      },
      {
        "role": "main",
        "entity": "buchungen",
        "fields": [
          {
            "key": "bis",
            "required": true
          },
          {
            "key": "von",
            "required": true
          }
        ],
        "systemFields": [],
        "deviceFields": [],
        "keyField": null,
        "linkRef": null,
        "shownRef": "geraet"
      }
    ],
    "selections": [
      {
        "kind": "one",
        "field": "geraet",
        "source": "geraete"
      }
    ],
    "counters": [],
    "previews": [],
    "extras": [],
    "reads": {
      "geraete": [
        "zustand"
      ]
    },
    "choices": [
      {
        "id": "booking",
        "on": {
          "part": "main",
          "field": null
        },
        "source": {
          "kind": "period",
          "from": "von",
          "to": "bis",
          "unit": "night"
        },
        "taken": {
          "entity": "buchungen",
          "per": "geraet",
          "keys": [],
          "period": {
            "from": "von",
            "to": "bis"
          },
          "free": {
            "statusField": "status",
            "freeKeys": [
              "zurueckgegeben",
              "storniert"
            ]
          },
          "skip": null
        },
        "max": {
          "each": 1,
          "stock": null,
          "perSend": null
        }
      }
    ]
  }
};
