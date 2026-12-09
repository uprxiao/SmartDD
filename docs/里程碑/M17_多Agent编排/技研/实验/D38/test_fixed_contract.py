"""Fixed D38 workflow acceptance cases, deliberately independent of any model or tool dispatcher."""

from pathlib import Path
import tempfile
import unittest

from fixed_contract import FixedContract, Rejected


class Contract(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix="d38-contract-")
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        self.ledger = FixedContract(self.root)
        self.addCleanup(lambda: self.ledger.close())
        self.counter = 0

    def review(self, actor, kind, row, verdict="PASS", key=None):
        self.counter += 1
        self.ledger.report_review(actor, kind, row["sha"], verdict, key or f"review-{self.counter}")

    def accepted(self, limit=None):
        row = self.ledger.submit("product", "requirements", "确定的活动需求")
        self.ledger.confirm("user", row["version"], row["sha"])
        self.ledger.accept("user", dispatch_limit=limit)
        return row

    def design_ready(self):
        row = self.ledger.submit("architect", "architecture", "本机 SQLite 与 HTTP 方案")
        self.review("architect-review", "architecture", row)
        return row

    def cases_ready(self):
        row = self.ledger.submit("test", "test-cases", "按验收项执行")
        self.ledger.adopt_cases("manager", row["sha"])
        self.review("spec-review", "test-cases", row)
        return row

    def code_ready(self, kind="code-a", body="合成代码候选"):
        role = "dev-a" if kind == "code-a" else "dev-b"
        row = self.ledger.submit(role, kind, body)
        self.review("engineering-review", kind, row)
        self.review("spec-review", kind, row)
        return row

    def delivery_ready(self):
        self.accepted()
        self.design_ready()
        self.cases_ready()
        self.code_ready("code-a")
        self.code_ready("code-b")
        self.ledger.submit("test", "test-report", "合成完成测试报告")
        self.ledger.mark_fixture_oracle("test", True)

    def test_H01_user_confirmation_and_no_run(self):
        first = self.ledger.submit("product", "requirements", "初稿")
        self.assertFalse(self.ledger.meta("accepted"))
        with self.assertRaisesRegex(Rejected, "NO_RUN"):
            self.ledger.submit("architect", "architecture", "提前设计")
        with self.assertRaisesRegex(Rejected, "CONFIRMATION"):
            self.ledger.confirm("manager", first["version"], first["sha"])
        self.ledger.confirm("user", first["version"], first["sha"])
        second = self.ledger.submit("product", "requirements", "用户新稿")
        with self.assertRaisesRegex(Rejected, "CONFIRMATION"):
            self.ledger.accept("user")
        self.ledger.confirm("user", second["version"], second["sha"])
        self.ledger.accept("user")
        self.assertTrue(self.ledger.meta("accepted"))
        with self.assertRaisesRegex(Rejected, "FROZEN"):
            self.ledger.submit("product", "requirements", "运行期间变更")

    def test_H02_md_version_handoff(self):
        first = self.ledger.submit("product", "requirements", "v1 内容")
        second = self.ledger.submit("product", "requirements", "v2 内容")
        self.assertEqual(second["version"], 2)
        self.assertNotEqual(first["sha"], second["sha"])
        self.assertEqual(self.ledger.read("manager", "requirements", 1), "v1 内容")
        handoff = self.ledger.current_handoff("architect", "requirements", second["sha"])
        self.assertEqual((handoff["version"], handoff["body"]), (2, "v2 内容"))
        with self.assertRaisesRegex(Rejected, "STALE"):
            self.ledger.current_handoff("architect", "requirements", first["sha"])

    def test_H03_owner_and_confidential_boundary(self):
        self.ledger.submit("test", "independent-data", "独立合成判据")
        self.assertEqual(self.ledger.read("test", "independent-data"), "独立合成判据")
        for actor in ("manager", "dev-a", "spec-review"):
            with self.assertRaisesRegex(Rejected, "ACL"):
                self.ledger.read(actor, "independent-data")
        with self.assertRaisesRegex(Rejected, "ACL"):
            self.ledger.read("test", "independent-data", work="work-two")
        with self.assertRaisesRegex(Rejected, "OWNER"):
            self.ledger.submit("manager", "requirements", "代作者改稿")
        with self.assertRaisesRegex(Rejected, "OWNER"):
            self.ledger.submit(None, "arbitrary", "非法类型")

    def test_H04_architecture_condition(self):
        self.accepted()
        row = self.ledger.submit("architect", "architecture", "初版技术方案")
        self.assertEqual(self.ledger.required("architecture"), ["architect-review"])
        with self.assertRaisesRegex(Rejected, "UNREVIEWED_ARCHITECTURE"):
            self.ledger.submit("dev-a", "code-a", "提前实现")
        self.review("architect-review", "architecture", row)
        self.assertTrue(self.ledger.ready("architecture"))

    def test_H05_adopted_test_cases_gate(self):
        self.accepted()
        self.design_ready()
        first = self.ledger.submit("test", "test-cases", "旧版用例")
        self.assertFalse(self.ledger.ready("test-cases"))
        self.ledger.adopt_cases("manager", first["sha"])
        with self.assertRaisesRegex(Rejected, "UNREVIEWED_CASES"):
            self.ledger.submit("dev-a", "code-a", "提前实现")
        self.review("spec-review", "test-cases", first, "FAIL")
        second = self.ledger.submit("test", "test-cases", "修订用例")
        with self.assertRaisesRegex(Rejected, "STALE"):
            self.ledger.adopt_cases("manager", first["sha"])
        self.ledger.adopt_cases("manager", second["sha"])
        self.review("spec-review", "test-cases", second)
        self.assertTrue(self.ledger.ready("test-cases"))
        self.ledger.submit("dev-a", "code-a", "允许进入代码候选")

    def test_H06_dual_review_auto_and_stale(self):
        self.accepted()
        self.design_ready()
        self.cases_ready()
        first = self.ledger.submit("dev-a", "code-a", "一行改动 v1")
        self.assertEqual(self.ledger.required("code-a"), ["engineering-review", "spec-review"])
        self.review("engineering-review", "code-a", first)
        self.assertFalse(self.ledger.ready("code-a"))
        self.review("spec-review", "code-a", first, "FAIL")
        second = self.ledger.submit("dev-a", "code-a", "一行改动 v2")
        with self.assertRaisesRegex(Rejected, "STALE"):
            self.review("spec-review", "code-a", first)
        self.review("spec-review", "code-a", second)
        self.assertFalse(self.ledger.ready("code-a"))
        self.review("engineering-review", "code-a", second)
        self.assertTrue(self.ledger.ready("code-a"))

    def test_H07_blocked_does_not_count_fail(self):
        self.accepted()
        row = self.ledger.submit("architect", "architecture", "缺前置验证")
        self.review("architect-review", "architecture", row, "BLOCKED")
        self.assertEqual(self.ledger.failures("architecture", "architect-review"), 0)
        self.assertFalse(self.ledger.ready("architecture"))
        self.review("architect-review", "architecture", row)
        self.assertTrue(self.ledger.ready("architecture"))

    def test_H08_four_failures_and_replay(self):
        self.accepted()
        for index in range(1, 5):
            row = self.ledger.submit("architect", "architecture", f"未合格方案 {index}")
            self.review("architect-review", "architecture", row, "FAIL", key=f"fail-{index}")
            self.review("architect-review", "architecture", row, "FAIL", key=f"fail-{index}")
            self.assertEqual(self.ledger.failures("architecture", "architect-review"), index)
        with self.assertRaisesRegex(Rejected, "EXECUTION_FAULT"):
            self.ledger.submit("architect", "architecture", "违规第五自动轮")
        self.assertFalse(self.ledger.ready("architecture"))

    def test_H09_review_author_identity(self):
        self.accepted()
        self.design_ready()
        row = self.ledger.submit("dev-b", "code-b", "代码")
        for actor in ("dev-b", "manager", "architect-review"):
            with self.assertRaisesRegex(Rejected, "REVIEWER"):
                self.review(actor, "code-b", row)
        self.assertFalse(self.ledger.ready("code-b"))

    def test_H10_member_queue_and_independent_resources(self):
        self.accepted()
        for task, key in [("prepare-a", "a"), ("a-next", "next"), ("prepare-b", "b")]:
            self.ledger.enqueue(task, key)
        self.ledger.start("a")
        self.ledger.start("b")
        with self.assertRaisesRegex(Rejected, "MEMBER_BUSY"):
            self.ledger.start("next")
        self.ledger.finish("a", "finished")
        self.ledger.start("next")
        self.assertEqual({row["op"] for row in self.ledger.attempts() if row["state"] == "active"}, {"b", "next"})

    def test_H11_shared_resource_only_blocks_relevant(self):
        self.accepted()
        self.ledger.enqueue("prepare-a", "a")
        self.ledger.enqueue("conflict-b", "conflict")
        self.ledger.enqueue("review-one", "review")
        self.ledger.start("a")
        with self.assertRaisesRegex(Rejected, "RESOURCE_BUSY"):
            self.ledger.start("conflict")
        self.ledger.start("review")
        self.ledger.finish("a", "finished")
        self.ledger.start("conflict")

    def test_H12_parent_budget_counts_unknown(self):
        self.accepted(limit=2)
        for task, key in [("prepare-a", "a"), ("prepare-b", "b"), ("review-one", "review")]:
            self.ledger.enqueue(task, key)
        self.ledger.start("a")
        self.ledger.finish("a", "unknown")
        self.ledger.start("b")
        self.assertEqual(self.ledger.used(), 2)
        with self.assertRaisesRegex(Rejected, "BUDGET"):
            self.ledger.start("review")

    def test_H13_hard_amount_unproven(self):
        row = self.ledger.submit("product", "requirements", "需求")
        self.ledger.confirm("user", row["version"], row["sha"])
        with self.assertRaisesRegex(Rejected, "HARD_AMOUNT_UNPROVEN"):
            self.ledger.accept("user", hard_amount=10)
        self.assertFalse(self.ledger.meta("accepted"))
        self.ledger.accept("user")
        self.assertIsNone(self.ledger.meta("budget"))

    def test_H14_restart_preserves_queue_and_unknown_key(self):
        self.accepted()
        self.ledger.enqueue("prepare-a", "a")
        self.ledger.enqueue("a-next", "next")
        self.ledger.enqueue("prepare-b", "b")
        self.ledger.start("a")
        self.ledger.restart_interrupted()
        before = self.ledger.attempts()
        self.ledger.close()
        self.ledger = FixedContract(self.root)
        self.assertEqual(before, self.ledger.attempts())
        self.assertEqual([r["state"] for r in before], ["unknown", "queued", "queued"])
        with self.assertRaisesRegex(Rejected, "WAIT_CONTINUE"):
            self.ledger.start("b")
        with self.assertRaisesRegex(Rejected, "USER_REQUIRED"):
            self.ledger.continue_work("manager")
        self.ledger.continue_work("user")
        self.assertEqual(self.ledger.enqueue("prepare-a", "a"), before[0]["seq"])
        with self.assertRaisesRegex(Rejected, "RETRY_FORBIDDEN"):
            self.ledger.retry("a", "new-key")
        with self.assertRaisesRegex(Rejected, "MEMBER_BUSY"):
            self.ledger.start("next")
        self.ledger.start("b")
        self.ledger.finish("a", "finished")  # fixed reconciliation event for the original key
        self.ledger.start("next")

    def test_H15_limited_safe_retry(self):
        self.accepted()
        self.ledger.enqueue("prepare-a", "a")
        self.ledger.start("a")
        self.ledger.finish("a", "temporary-failure")
        self.ledger.retry("a", "a-retry")
        with self.assertRaisesRegex(Rejected, "RETRY_FORBIDDEN"):
            self.ledger.retry("a", "another-retry")
        self.ledger.start("a-retry")
        self.ledger.finish("a-retry", "temporary-failure")
        with self.assertRaisesRegex(Rejected, "RETRY_FORBIDDEN"):
            self.ledger.retry("a-retry", "third")
        self.ledger.enqueue("prepare-b", "b")
        self.ledger.start("b")
        self.ledger.finish("b", "permission")
        with self.assertRaisesRegex(Rejected, "RETRY_FORBIDDEN"):
            self.ledger.retry("b", "permission-retry")

    def test_H16_delivery_current_evidence_only(self):
        self.delivery_ready()
        changed = self.code_ready("code-a", "新代码")
        self.assertEqual(changed["version"], 2)
        with self.assertRaisesRegex(Rejected, "DELIVERY_GATE"):
            self.ledger.deliver("manager")
        self.ledger.mark_fixture_oracle("test", True)
        with self.assertRaisesRegex(Rejected, "DELIVERY_GATE"):
            self.ledger.deliver("manager")  # old report still binds old versions
        self.ledger.submit("test", "test-report", "当前准确测试报告")
        with self.assertRaisesRegex(Rejected, "DELIVERY_GATE"):
            self.ledger.deliver("dev-a")
        self.ledger.deliver("manager")
        self.assertTrue(self.ledger.meta("completed"))

    def test_H17_private_memory_source_and_independence(self):
        self.delivery_ready()
        with self.assertRaisesRegex(Rejected, "MEMORY_SOURCE"):
            self.ledger.add_memory("dev-a", "lesson-a", "code-a", "尚未交付")
        self.ledger.submit("test", "independent-data", "不共享判据")
        self.ledger.deliver("manager")
        self.ledger.add_memory("dev-a", "lesson-a", "code-a", "容量事务已验证")
        self.assertEqual(len(self.ledger.memory_for("dev-a", "work-two")), 1)
        self.assertEqual(self.ledger.memory_for("dev-b", "work-two"), [])
        with self.assertRaisesRegex(Rejected, "MEMORY_SOURCE"):
            self.ledger.add_memory("test", "lesson-b", "independent-data", "机密测试原始资料")
        with self.assertRaisesRegex(Rejected, "MEMORY_SOURCE"):
            self.ledger.add_memory("dev-b", "lesson-b", "code-b", "敏感候选", sensitive=True)

    def test_H18_shared_memory_approval_and_revoke(self):
        self.delivery_ready()
        self.ledger.deliver("manager")
        self.ledger.add_memory("dev-a", "lesson-a", "code-a", "普通经验")
        self.ledger.add_memory("dev-b", "lesson-b", "code-b", "重要规则候选")
        with self.assertRaisesRegex(Rejected, "MEMORY_APPROVAL"):
            self.ledger.share_memory("dev-a", "lesson-a")
        self.ledger.share_memory("manager", "lesson-a")
        with self.assertRaisesRegex(Rejected, "MEMORY_APPROVAL"):
            self.ledger.share_memory("manager", "lesson-b")
        self.ledger.share_memory("user", "lesson-b")
        self.assertEqual([r["id"] for r in self.ledger.memory_for("product", "work-two")], ["lesson-a", "lesson-b"])
        with self.assertRaisesRegex(Rejected, "ACL"):
            self.ledger.memory_for("product", "other-project")
        self.ledger.revoke_memory("user", "lesson-a")
        self.ledger.close()
        self.ledger = FixedContract(self.root)
        self.assertEqual([r["id"] for r in self.ledger.memory_for("product", "work-two")], ["lesson-b"])
        self.assertEqual(self.ledger.db.execute("SELECT active FROM memory WHERE id='lesson-a'").fetchone()[0], 0)

    def test_H19_fixed_identity_replay_and_order(self):
        self.accepted()
        with self.assertRaisesRegex(Rejected, "FIXTURE_TASK"):
            self.ledger.enqueue("arbitrary-target", "x")
        seq = self.ledger.enqueue("prepare-a", "first")
        self.assertEqual(seq, self.ledger.enqueue("prepare-a", "first"))
        with self.assertRaisesRegex(Rejected, "REPLAY_CONFLICT"):
            self.ledger.enqueue("prepare-b", "first")
        self.ledger.enqueue("a-next", "second")
        with self.assertRaisesRegex(Rejected, "EARLIER_READY"):
            self.ledger.start("second")
        self.ledger.start("first")

    def test_H20_digest_tamper_blocks_gate(self):
        self.accepted()
        row = self.design_ready()
        (self.root / row["file"]).write_text("篡改候选")
        with self.assertRaisesRegex(Rejected, "DIGEST"):
            self.ledger.current_handoff("architect-review", "architecture", row["sha"])
        self.assertFalse(self.ledger.ready("architecture"))
        with self.assertRaisesRegex(Rejected, "UNREVIEWED_ARCHITECTURE"):
            self.ledger.submit("dev-a", "code-a", "不可继续")


if __name__ == "__main__":
    unittest.main(verbosity=2)
