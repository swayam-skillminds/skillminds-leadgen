"""UI-4 (projects, records, organisation detail) backend additions.

* ``GET /runs/{id}/records?against=N``: compared with a named run, each record's
  ``change`` is what changed since that run ended (the diff's verdict, not this
  run's own writes), with ``change_reason`` for a known organisation that gained a
  new signal. The counts, the ``change`` filter and the export's Change column agree.
* ``POST /suppression-lists/{id}/entries`` returns the added entries with their ids,
  so the UI can take one back.
"""

from __future__ import annotations

import io
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent))

from leadscraper.api import create_app  # noqa: E402
from test_api import PREFIX, config_document  # noqa: E402


@pytest.fixture
def engine():
    from app_db import fresh_application_db

    engine = fresh_application_db()
    yield engine
    engine.dispose()


@pytest.fixture
def client(engine):
    with TestClient(create_app(engine)) as client:
        yield client


def _runs(engine, document):
    """Three runs of one project: Acme and Beta; then Acme (+ a new signal), Beta and
    Gamma; then Acme alone."""
    from leadscraper.core.lead import Lead
    from leadscraper.db.runs import finish_run, start_run
    from leadscraper.db.store import LeadStore
    from leadscraper.services.workspace import default_workspace

    ws = default_workspace(engine)

    def lead(name, phone):
        return Lead(business_name=name, locality="Baner", category="Dentists",
                    phones=[phone], sources=["google_maps"])

    acme, beta = lead("Acme Dental", "+919820000001"), lead("Beta Dental", "+919820000002")
    gamma = lead("Gamma Dental", "+919820000003")

    def run(leads, signals=()):
        store = LeadStore(engine, project=document["project"], country="IN")
        run_id = start_run(engine, ws.id, store.project_id, config_snapshot=document)
        store.run_id = run_id
        ids = [store.upsert(item)[0] for item in leads]
        store.tag_thread("hiring")
        for index, key in signals:
            store.add_signal(ids[index], "hiring", key=key, title=f"Hiring: {key}")
        store.close()
        finish_run(engine, run_id, stats={"engine": {}})
        return run_id

    first = run([acme, beta])
    second = run([acme, beta, gamma], signals=[(0, "react-dev")])
    third = run([acme])
    return first, second, third


def test_records_compared_with_a_run_follow_the_diff(client, engine):
    first, second, third = _runs(engine, config_document("Compare"))
    url = f"{PREFIX}/runs/{second}/records"
    compared = client.get(url, params={"against": first}).json()
    by_name = {i["name"]: i for i in compared["items"]}
    assert compared["against"] == first
    assert by_name["Gamma Dental"]["change"] == "new"
    assert by_name["Acme Dental"]["change"] == "updated"
    assert by_name["Acme Dental"]["change_reason"] == "new signal: Hiring: react-dev"
    assert by_name["Beta Dental"]["change"] == "unchanged"
    assert by_name["Beta Dental"]["change_reason"] is None
    diff = client.get(f"{PREFIX}/runs/{second}/diff", params={"against": first}).json()
    assert {i["name"]: i["change"] for i in diff["items"]} == {
        n: i["change"] for n, i in by_name.items()}
    assert compared["counts"] == {c: diff["counts"][c] for c in ("new", "updated", "unchanged")}
    # The change filter keeps the compared verdicts.
    updated = client.get(url, params={"against": first, "change": "updated"}).json()
    assert [i["name"] for i in updated["items"]] == ["Acme Dental"]


def test_against_an_older_run_counts_what_arrived_since_it(client, engine):
    first, second, third = _runs(engine, config_document("Older"))
    url = f"{PREFIX}/runs/{third}/records"
    # The third run found Acme again with nothing to add...
    plain = client.get(url).json()
    assert [(i["name"], i["change"], i["change_reason"]) for i in plain["items"]] == [
        ("Acme Dental", "unchanged", None)]
    # ...but since the first run ended, Acme gained a signal (the second run's).
    since_first = client.get(url, params={"against": first}).json()
    assert since_first["items"][0]["change"] == "updated"
    assert since_first["items"][0]["change_reason"] == "new signal: Hiring: react-dev"
    # Gone since the first run: Beta (the diff's only_in_against; not a record of this run).
    diff = client.get(f"{PREFIX}/runs/{third}/diff", params={"against": first}).json()
    assert diff["counts"]["only_in_against"] == 1
    assert {i["name"] for i in diff["items"] if i["change"] == "only_in_against"} == {
        "Beta Dental"}


def test_the_workbook_compared_with_a_run_says_the_same(client, engine):
    from openpyxl import load_workbook

    first, second, _ = _runs(engine, config_document("Book"))
    page = client.get(f"{PREFIX}/runs/{second}/records",
                      params={"against": first, "limit": 500}).json()
    book = client.get(f"{PREFIX}/runs/{second}/export.xlsx",
                      params={"against": first, "as_of": page["generated_at"]})
    sheet = load_workbook(io.BytesIO(book.content))["Records"]
    header = [c.value for c in sheet[1]]
    rows = [dict(zip(header, [c.value for c in row])) for row in sheet.iter_rows(min_row=2)]
    words = {"new": "New", "updated": "Updated", "unchanged": "Unchanged"}
    assert [r["Change"] for r in rows] == [words[i["change"]] for i in page["items"]]
    assert [r["Score"] for r in rows] == [i["score"] for i in page["items"]]


def test_comparing_with_a_run_of_another_project_is_refused(client, engine):
    first, *_ = _runs(engine, config_document("Here"))
    _, other, _ = _runs(engine, config_document("There"))
    answer = client.get(f"{PREFIX}/runs/{other}/records", params={"against": first})
    assert answer.status_code == 422


def test_added_entries_come_back_with_ids_and_can_be_taken_back(client, engine):
    _runs(engine, config_document("Suppress"))
    listing = client.post(f"{PREFIX}/suppression-lists",
                          json={"name": "Do not contact", "mode": "exclude"}).json()
    added = client.post(f"{PREFIX}/suppression-lists/{listing['id']}/entries",
                        json={"entries": [{"kind": "phone", "value": "+919820000002"},
                                          {"value": "+919820000002"}]}).json()
    assert added["added"] == 1 and added["skipped"] == 1
    [entry] = added["entries"]
    assert entry["kind"] == "phone" and entry["value"] == "+919820000002"
    again = client.post(f"{PREFIX}/suppression-lists/{listing['id']}/entries",
                        json={"entries": [{"value": "+919820000002"}]}).json()
    assert again["added"] == 0 and again["entries"] == []
    removed = client.delete(
        f"{PREFIX}/suppression-lists/{listing['id']}/entries/{entry['id']}")
    assert removed.status_code == 204
    entries = client.get(f"{PREFIX}/suppression-lists/{listing['id']}/entries").json()
    assert entries["total"] == 0


def test_a_list_the_search_names_takes_the_record_out_at_once(client, engine):
    """The drawer's "leave out of exports": the next records page and export drop it."""
    document = {**config_document("Leave out"),
                "filters": {"suppression_lists": ["Do not contact"]}}
    first, second, _ = _runs(engine, document)
    url = f"{PREFIX}/runs/{second}/records"
    assert client.get(url).json()["total"] == 3            # cached from here on
    listing = client.post(f"{PREFIX}/suppression-lists",
                          json={"name": "Do not contact"}).json()
    client.post(f"{PREFIX}/suppression-lists/{listing['id']}/entries",
                json={"entries": [{"value": "+919820000002"}]})
    page = client.get(url).json()
    assert page["total"] == 2 and page["excluded"] == 1
    assert "Beta Dental" not in {i["name"] for i in page["items"]}
    csv = client.get(f"{PREFIX}/runs/{second}/export.csv").text
    assert "Beta Dental" not in csv and "Acme Dental" in csv
