"""Independent frozen D21 black-box tests; no candidate implementation or agent tasks."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from copy import deepcopy
from importlib import import_module
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch

START = "2026-12-07T01:00:00Z"
FRIDAY = "2026-12-04T07:00:00Z"
STATES = ("NEW", "ASSIGNED", "IN_PROGRESS", "AWAITING_ACCEPTANCE", "CLOSED", "REJECTED")
TICKET_FIELDS = {
    "id", "device_id", "category", "description", "priority", "reporter", "state",
    "assignee", "rejection_reason", "version", "report_count", "created_at",
    "updated_at", "sla_due_at", "resolved_at",
}


def module(name):
    return import_module("repair." + name)


def payload(**updates):
    result = {
        "device_id": "D-01", "category": "electrical", "description": "power fault",
        "priority": "P1", "reporter": "Alice",
    }
    result.update(updates)
    return result


class Clock:
    def __init__(self, value=START):
        self.value = value

    def __call__(self):
        return self.value


@contextmanager
def fixture(clock=None):
    with tempfile.TemporaryDirectory(prefix="d21-oracle-db-") as root:
        path = Path(root) / "tickets.sqlite"
        clock = clock or Clock()
        yield module("service").RepairService(module("storage").Storage(path), clock), clock, path


@contextmanager
def serve(service):
    server = module("http_api").make_server(service, host="127.0.0.1", port=0)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield server.server_address[1]
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)
        if thread.is_alive():
            raise RuntimeError("HTTP server did not stop")


def request(port, method, path, payload=None, raw=None):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    try:
        data = raw if raw is not None else (
            None if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
        )
        headers = {} if data is None else {"Content-Type": "application/json"}
        conn.request(method, path, body=data, headers=headers)
        response = conn.getresponse()
        content = response.read().decode("utf-8")
        return response.status, {k.lower(): v for k, v in response.getheaders()}, json.loads(content), content
    finally:
        conn.close()


class Acceptance(unittest.TestCase):
    def error(self, code, func, *args, **kwargs):
        with self.assertRaises(module("domain").RepairError) as caught:
            func(*args, **kwargs)
        self.assertEqual(caught.exception.code, code)
        self.assertTrue(str(caught.exception).strip())

    def ticket(self, service, **updates):
        return service.create(payload(**updates))["ticket"]

    def advance(self, service, ticket, state, **fields):
        return service.transition(ticket["id"], {
            "version": ticket["version"], "state": state, **fields,
        })

    def awaiting(self, service, ticket, assignee="Engineer A"):
        ticket = self.advance(service, ticket, "ASSIGNED", assignee=assignee)
        ticket = self.advance(service, ticket, "IN_PROGRESS")
        return self.advance(service, ticket, "AWAITING_ACCEPTANCE")

    def close(self, service, ticket, assignee="Engineer A"):
        return self.advance(service, self.awaiting(service, ticket, assignee), "CLOSED")

    def http_result(self, response, status):
        actual_status, headers, body, raw = response
        self.assertEqual(actual_status, status)
        self.assertIn("application/json", headers.get("content-type", "").lower())
        self.assertNotIn("Traceback (most recent call last)", raw)
        return body

    def http_error(self, response, status, code):
        body = self.http_result(response, status)
        self.assertIsInstance(body, dict)
        self.assertIsInstance(body.get("error"), dict)
        self.assertEqual(body["error"].get("code"), code)
        self.assertIsInstance(body["error"].get("message"), str)
        self.assertTrue(body["error"]["message"].strip())
        return response[1]

    def test_AC01_creation_normalization(self):
        data = payload(device_id="  D-Ab  ", description="  汉字故障  ", reporter=" Alice ")
        original = deepcopy(data)
        result = module("domain").validate_new(data)
        self.assertEqual(result, payload(device_id="D-Ab", description="汉字故障", reporter="Alice"))
        self.assertEqual(data, original)
        maximal = payload(device_id="A"*40, description="汉"*300, reporter="N"*80)
        self.assertEqual(module("domain").validate_new(maximal), maximal)

    def test_AC02_creation_invalid_inputs(self):
        validate = module("domain").validate_new
        cases = [
            None, [], "string", 7, {k:v for k,v in payload().items() if k!="reporter"},
            {**payload(), "extra":"x"}, payload(device_id=""), payload(device_id=" "*3),
            payload(device_id="a"*41), payload(device_id=1), payload(description=" "*3),
            payload(description="a"*301), payload(description=False), payload(reporter=""),
            payload(reporter="a"*81), payload(reporter=None), payload(category="Electrical"),
            payload(category="wrong"), payload(category=[]), payload(priority="p1"),
            payload(priority="P0"), payload(priority=1),
        ]
        for value in cases:
            with self.subTest(value=repr(value)[:100]):
                self.error("INVALID", validate, value)

    def test_AC03_state_graph(self):
        edges = {
            ("NEW","ASSIGNED"), ("ASSIGNED","IN_PROGRESS"),
            ("IN_PROGRESS","AWAITING_ACCEPTANCE"),
            ("AWAITING_ACCEPTANCE","CLOSED"), ("AWAITING_ACCEPTANCE","REJECTED"),
        }
        allowed = module("domain").allowed_transition
        for state in STATES + ("UNKNOWN",):
            for nxt in STATES + ("UNKNOWN",):
                with self.subTest(state=state, target=nxt):
                    result = allowed(state, nxt)
                    self.assertIs(type(result), bool)
                    self.assertEqual(result, (state,nxt) in edges)

    def test_AC04_initial_record(self):
        with fixture(Clock("2026-12-07T09:30:00+08:00")) as (service, _, _):
            result = service.create(payload())
            self.assertIs(result["merged"], False)
            t = result["ticket"]
            self.assertEqual(set(t), TICKET_FIELDS)
            self.assertIs(type(t["id"]), int)
            self.assertGreater(t["id"], 0)
            self.assertEqual({k:t[k] for k in payload()}, payload())
            self.assertEqual({k:t[k] for k in ("state","assignee","version","report_count","rejection_reason",
                                             "created_at","updated_at","sla_due_at","resolved_at")}, {
                "state":"NEW","assignee":None,"version":1,"report_count":1,"rejection_reason":None,
                "created_at":"2026-12-07T01:30:00Z","updated_at":"2026-12-07T01:30:00Z",
                "sla_due_at":"2026-12-07T05:30:00Z","resolved_at":None,
            })
            self.assertEqual(service.get(t["id"]), t)

    def test_AC05_full_successful_transition(self):
        with fixture() as (service, clock, _):
            t = self.ticket(service)
            initial = deepcopy(t)
            for index, (state, fields) in enumerate([
                ("ASSIGNED", {"assignee":"  Engineer A  "}),
                ("IN_PROGRESS", {}), ("AWAITING_ACCEPTANCE", {}), ("CLOSED", {}),
            ], start=2):
                clock.value = "2026-12-07T01:00:%02dZ" % index
                t = self.advance(service, t, state, **fields)
                self.assertEqual((t["state"], t["version"], t["assignee"]),
                                 (state,index,"Engineer A"))
                self.assertEqual(t["updated_at"], clock.value)
                self.assertEqual(t["created_at"], initial["created_at"])
                self.assertEqual(t["report_count"], 1)
                self.assertEqual(t["sla_due_at"], initial["sla_due_at"])
                self.assertEqual(t["resolved_at"], clock.value if state=="CLOSED" else None)
                self.assertEqual(service.get(t["id"]), t)

    def test_AC06_rejected_terminal(self):
        with fixture() as (service, clock, _):
            t = self.awaiting(service, self.ticket(service))
            clock.value = "2026-12-07T10:02:03+08:00"
            t = self.advance(service,t,"REJECTED",reason="  unable to reproduce  ")
            self.assertEqual((t["state"],t["version"],t["rejection_reason"],t["resolved_at"]),
                             ("REJECTED",5,"unable to reproduce","2026-12-07T02:02:03Z"))
            self.error("INVALID", self.advance, service,t,"CLOSED")
            self.assertEqual(service.get(t["id"]), t)

    def test_AC07_invalid_transition_no_mutation(self):
        with fixture() as (service, _, _):
            t = self.ticket(service)
            for nxt in ("NEW","IN_PROGRESS","AWAITING_ACCEPTANCE","CLOSED","REJECTED"):
                self.error("INVALID", self.advance, service,t,nxt)
                self.assertEqual(service.get(t["id"]), t)
            t = self.advance(service,t,"ASSIGNED",assignee="X")
            for nxt in ("NEW","ASSIGNED","CLOSED"):
                self.error("INVALID", self.advance, service,t,nxt)
                self.assertEqual(service.get(t["id"]), t)
            t = self.advance(service,t,"IN_PROGRESS")
            t = self.advance(service,t,"AWAITING_ACCEPTANCE")
            t = self.advance(service,t,"CLOSED")
            self.error("INVALID", self.advance, service,t,"CLOSED")
            self.error("INVALID", self.advance, service,t,"IN_PROGRESS")
            self.assertEqual(service.get(t["id"]), t)

    def test_AC08_transition_validation(self):
        with fixture() as (service, _, _):
            t = self.ticket(service)
            base = {"version":1,"state":"ASSIGNED","assignee":"X"}
            cases = [
                None, [], {}, {"state":"ASSIGNED","assignee":"X"}, {**base,"version":True},
                {**base,"version":0}, {**base,"version":"1"}, {**base,"version":1.5},
                {**base,"assignee":""}, {**base,"assignee":" "*3}, {**base,"assignee":"x"*81},
                {**base,"assignee":None}, {**base,"assignee":1},
                {"version":1,"state":"ASSIGNED"}, {**base,"reason":"not allowed"},
                {**base,"extra":"not allowed"}, {**base,"state":"assigned"},
            ]
            for data in cases:
                with self.subTest(data=data):
                    self.error("INVALID", service.transition, t["id"], data)
                    self.assertEqual(service.get(t["id"]), t)
            t = self.advance(service,t,"ASSIGNED",assignee="X")
            self.error("INVALID", self.advance, service,t,"IN_PROGRESS",assignee="Y")
            self.error("INVALID", self.advance, service,t,"IN_PROGRESS",reason="Y")
            t = self.advance(service,t,"IN_PROGRESS")
            t = self.advance(service,t,"AWAITING_ACCEPTANCE")
            for reason in ("", " "*3, "x"*301, None, 1):
                self.error("INVALID", self.advance, service,t,"REJECTED",reason=reason)
                self.assertEqual(service.get(t["id"]),t)
            self.error("INVALID", self.advance, service,t,"REJECTED")
            self.error("INVALID", self.advance, service,t,"CLOSED",reason="Y")

    def test_AC09_unknown_and_invalid_ids(self):
        with fixture() as (service, _, _):
            update = {"version":1,"state":"ASSIGNED","assignee":"Y"}
            self.error("NOT_FOUND", service.get, 987654)
            self.error("NOT_FOUND", service.transition, 987654,update)
            for invalid in (0,-1,True,"1",1.0,None):
                self.error("INVALID",service.get,invalid)
                self.error("INVALID",service.transition,invalid,update)

    def test_AC10_duplicate_preserves_original(self):
        with fixture() as (service, clock, _):
            t = self.ticket(service)
            clock.value = "2026-12-07T02:13:20Z"
            result = service.create(payload(device_id=" D-01 ", priority="P3",
                                            description="different",reporter="Bob"))
            self.assertIs(result["merged"],True)
            expected = {**t,"version":2,"report_count":2,"updated_at":clock.value}
            self.assertEqual(result["ticket"],expected)
            self.assertEqual(service.list(),[expected])

    def test_AC11_distinct_key_and_terminal_recreate(self):
        with fixture() as (service, _, _):
            first = self.ticket(service)
            other_category = self.ticket(service,category="network")
            other_device = self.ticket(service,device_id="D-02")
            self.assertEqual(len({x["id"] for x in (first,other_category,other_device)}),3)
            self.close(service,first)
            result = service.create(payload())
            self.assertIs(result["merged"],False)
            self.assertGreater(result["ticket"]["id"],first["id"])
            self.assertEqual(result["ticket"]["version"],1)
            rej = self.awaiting(service,other_category)
            self.advance(service,rej,"REJECTED",reason="duplicate elsewhere")
            result = service.create(payload(category="network"))
            self.assertIs(result["merged"],False)
            self.assertGreater(result["ticket"]["id"],other_category["id"])
            self.assertEqual(len(service.list()),5)

    def test_AC12_storage_reopen(self):
        with fixture() as (service, clock, path):
            first = self.ticket(service,device_id="D-old")
            first = self.advance(service,first,"ASSIGNED",assignee="X")
            second = self.ticket(service,device_id="D-new")
            self.assertTrue(path.is_file())
            reopened = module("service").RepairService(module("storage").Storage(str(path)),clock)
            self.assertEqual(reopened.list(),[first,second])
            self.assertEqual(reopened.get(first["id"]),first)
            again = reopened.create(payload(device_id="D-old"))
            self.assertIs(again["merged"],True)
            self.assertEqual(again["ticket"]["version"],3)
            self.assertEqual(again["ticket"]["assignee"],"X")
            self.assertEqual(service.get(first["id"]),again["ticket"])

    def test_AC13_stale_version_precedence(self):
        with fixture() as (service, _, _):
            t = self.ticket(service)
            new = self.advance(service,t,"ASSIGNED",assignee="X")
            self.error("CONFLICT",self.advance,service,t,"ASSIGNED",assignee="Y")
            self.assertEqual(service.get(t["id"]),new)

    def test_AC14_same_second_optimistic_lock(self):
        with fixture() as (service, clock, path):
            t = self.ticket(service)
            barrier = threading.Barrier(2, timeout=8)
            def attempt(assignee):
                independent = module("service").RepairService(module("storage").Storage(path),clock)
                barrier.wait()
                try:
                    return ("success", self.advance(independent,t,"ASSIGNED",assignee=assignee))
                except module("domain").RepairError as exc:
                    return (exc.code,None)
            with ThreadPoolExecutor(max_workers=2) as pool:
                results = [f.result(timeout=10) for f in
                           [pool.submit(attempt,"A"),pool.submit(attempt,"B")]]
            self.assertCountEqual([x[0] for x in results],["success","CONFLICT"])
            winner = next(x[1] for x in results if x[0]=="success")
            self.assertEqual(service.get(t["id"]),winner)
            self.assertEqual(winner["version"],2)
            self.assertIn(winner["assignee"],("A","B"))
            self.assertEqual(winner["updated_at"],START)

    def test_AC15_atomic_concurrent_duplicate(self):
        with fixture() as (service, clock, path):
            barrier = threading.Barrier(2, timeout=8)
            def attempt(reporter):
                independent = module("service").RepairService(module("storage").Storage(path),clock)
                barrier.wait()
                return independent.create(payload(reporter=reporter))
            with ThreadPoolExecutor(max_workers=2) as pool:
                results = [f.result(timeout=10) for f in
                           [pool.submit(attempt,"A"),pool.submit(attempt,"B")]]
            self.assertCountEqual([x["merged"] for x in results],[True,False])
            self.assertEqual(len({x["ticket"]["id"] for x in results}),1)
            tickets = service.list()
            self.assertEqual(len(tickets),1)
            self.assertEqual((tickets[0]["version"],tickets[0]["report_count"]),(2,2))

    def test_AC16_sla_work_duration(self):
        due = module("sla").due_at
        self.assertEqual(due(START,"P1"),"2026-12-07T05:00:00Z")
        self.assertEqual(due(START,"P2"),"2026-12-07T09:00:00Z")
        self.assertEqual(due(START,"P3"),"2026-12-08T09:00:00Z")
        self.assertEqual(due("2026-12-07T02:15:12Z","P1"),"2026-12-07T06:15:12Z")

    def test_AC17_sla_weekend_and_before_open(self):
        due = module("sla").due_at
        self.assertEqual(due(FRIDAY,"P1"),"2026-12-07T03:00:00Z")
        self.assertEqual(due("2026-12-05T04:00:00Z","P1"),"2026-12-07T05:00:00Z")
        self.assertEqual(due("2026-12-06T15:00:00Z","P1"),"2026-12-07T05:00:00Z")
        self.assertEqual(due("2026-12-07T00:59:59Z","P1"),"2026-12-07T05:00:00Z")

    def test_AC18_sla_exact_boundary(self):
        due = module("sla").due_at
        self.assertEqual(due("2026-12-04T05:00:00Z","P1"),"2026-12-04T09:00:00Z")
        self.assertEqual(due("2026-12-04T09:00:00Z","P1"),"2026-12-07T05:00:00Z")
        self.assertEqual(due("2026-12-07T09:00:01Z","P1"),"2026-12-08T05:00:00Z")

    def test_AC19_sla_timezone_validation(self):
        due = module("sla").due_at
        result = due(FRIDAY,"P1")
        self.assertEqual(due("2026-12-04T15:00:00+08:00","P1"),result)
        self.assertEqual(due("2026-12-04T02:00:00-05:00","P1"),result)
        for invalid in ("2026-12-04T07:00:00","2026-02-30T00:00:00Z", "bad",None,1):
            self.error("INVALID",due,invalid,"P1")
        for invalid in ("p1","P9",None,[]):
            self.error("INVALID",due,FRIDAY,invalid)

    def test_AC20_report_counts(self):
        with fixture() as (service, _, _):
            t = self.ticket(service,device_id="D-01",category="electrical")
            self.close(service,t,"A")
            t = self.ticket(service,device_id="D-01",category="mechanical")
            t = self.advance(service,t,"ASSIGNED",assignee="B")
            service.create(payload(device_id="D-01",category="mechanical"))
            self.ticket(service,device_id="D-02")
            result = module("reports").summarize(service.list())
            self.assertEqual(result["total"],3)
            self.assertEqual(result["by_device"],{"D-01":2,"D-02":1})
            self.assertEqual(result["by_assignee"],{"A":1,"B":1})

    def test_AC21_report_sla_rate(self):
        with fixture() as (service, clock, _):
            a = self.awaiting(service,self.ticket(service,device_id="on-time"))
            b = self.awaiting(service,self.ticket(service,device_id="late"))
            c = self.awaiting(service,self.ticket(service,device_id="rejected"))
            self.ticket(service,device_id="open")
            clock.value = "2026-12-07T05:00:00Z"
            self.advance(service,a,"CLOSED")
            clock.value = "2026-12-07T05:00:01Z"
            self.advance(service,b,"CLOSED")
            self.advance(service,c,"REJECTED",reason="irrelevant")
            result = module("reports").summarize(service.list())
            self.assertEqual(result["sla"],{"closed":2,"met":1,"rate":0.5})
            empty = module("reports").summarize([])
            self.assertEqual(empty,{"total":0,"by_device":{},"by_assignee":{},
                                   "sla":{"closed":0,"met":0,"rate":0.0}})
            self.assertEqual(module("reports").summarize(
                [x for x in service.list() if x["state"]!="CLOSED"])["sla"],
                {"closed":0,"met":0,"rate":0.0})

    def test_AC22_http_create_and_merge(self):
        with fixture() as (service, _, _):
            with serve(service) as port:
                a = self.http_result(request(port,"POST","/tickets",payload(description="设备故障")),201)
                b = self.http_result(request(port,"POST","/tickets",payload(priority="P3")),200)
                self.assertIs(a["merged"],False)
                self.assertIs(b["merged"],True)
                self.assertEqual(a["ticket"]["id"],b["ticket"]["id"])
                self.assertEqual(b["ticket"],{**a["ticket"],"report_count":2,"version":2})
                self.assertEqual(a["ticket"]["description"],"设备故障")

    def test_AC23_http_get_list_and_not_found(self):
        with fixture() as (service, _, _):
            t = self.ticket(service)
            with serve(service) as port:
                self.assertEqual(self.http_result(request(port,"GET","/tickets"),200),[t])
                self.assertEqual(self.http_result(request(port,"GET","/tickets/%d"%t["id"]),200),t)
                self.http_error(request(port,"GET","/tickets/987654"),404,"NOT_FOUND")

    def test_AC24_http_transition_and_conflict(self):
        with fixture() as (service, _, _):
            t = self.ticket(service)
            path = "/tickets/%d/transition" % t["id"]
            with serve(service) as port:
                updated = self.http_result(request(port,"POST",path,{"version":1,"state":"ASSIGNED",
                                                                   "assignee":"A"}),200)
                self.assertEqual((updated["version"],updated["state"],updated["assignee"]),
                                 (2,"ASSIGNED","A"))
                self.http_error(request(port,"POST",path,{"version":1,"state":"ASSIGNED",
                                                        "assignee":"B"}),409,"CONFLICT")
                self.assertEqual(service.get(t["id"]),updated)
                self.http_error(request(port,"POST","/tickets/987654/transition",
                                {"version":1,"state":"ASSIGNED","assignee":"B"}),404,"NOT_FOUND")

    def test_AC25_http_invalid_request(self):
        with fixture() as (service, _, _):
            with serve(service) as port:
                self.http_error(request(port,"POST","/tickets",raw=b"{bad"),400,"INVALID")
                self.http_error(request(port,"POST","/tickets",payload(priority="P0")),400,"INVALID")
                self.http_error(request(port,"POST","/tickets",payload={"extra":"bad"}),400,"INVALID")
                self.http_error(request(port,"GET","/tickets/abc"),400,"INVALID")
                self.http_error(request(port,"GET","/tickets/0"),400,"INVALID")
                self.assertEqual(service.list(),[])

    def test_AC26_http_method_and_route_semantics(self):
        with fixture() as (service, _, _):
            t = self.ticket(service)
            with serve(service) as port:
                for method,path,allow in [
                    ("PUT","/tickets",{"GET","POST"}),
                    ("POST","/tickets/%d"%t["id"],{"GET"}),
                    ("GET","/tickets/%d/transition"%t["id"],{"POST"}),
                    ("DELETE","/reports",{"GET"}),
                ]:
                    headers=self.http_error(request(port,method,path),405,"METHOD_NOT_ALLOWED")
                    self.assertTrue(allow.issubset({x.strip() for x in headers.get("allow","").split(",")}))
                self.http_error(request(port,"GET","/unknown"),404,"NOT_FOUND")
                self.http_error(request(port,"POST","/unknown",payload()),404,"NOT_FOUND")
                self.assertEqual(service.list(),[t])

    def test_AC27_http_report_reopen(self):
        with fixture() as (service, clock, path):
            t = self.close(service,self.ticket(service))
            expected = module("reports").summarize(service.list())
            with serve(service) as port:
                self.assertEqual(self.http_result(request(port,"GET","/reports"),200),expected)
            reopened = module("service").RepairService(module("storage").Storage(path),clock)
            with serve(reopened) as port:
                self.assertEqual(self.http_result(request(port,"GET","/reports"),200),expected)
                self.assertEqual(self.http_result(request(port,"GET","/tickets"),200),[t])

    def test_AC28_http_loopback_only(self):
        with fixture() as (service, _, _):
            # Never permit actual non-loopback bind in this test, even if an implementation is defective.
            with patch("socket.socket.bind", side_effect=AssertionError("unsafe bind attempted")) as bind:
                with self.assertRaises(Exception):
                    module("http_api").make_server(service, host="0.0.0.0", port=0)
                bind.assert_not_called()
            with serve(service) as port:
                self.http_error(request(port,"POST","/tickets",raw=b"[]"),400,"INVALID")
                self.assertEqual(self.http_result(request(port,"GET","/tickets"),200),[])
