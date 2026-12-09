"""Isolated study boundary for a proposed plan.

The expected artifact IDs/types, applicable quality policy and permitted
members are a *separately frozen* experiment fixture, not a plan field.
Not a native permission check or production artifact classifier.
"""
from candidate import digest, ContractError, validate_plan

def policy_fingerprint(config):
    return digest({"gates":config["gates"],"gateBindings":config["gateBindings"]})

def bind_plan(config,plan,frozen):
    if plan.get("scopeSha256")!=digest(frozen):
        raise ContractError("FROZEN_SCOPE_MISMATCH")
    if config["teamId"]!=frozen["teamId"] or config["revision"]!=frozen["configRevision"]:
        raise ContractError("FROZEN_TEAM_MISMATCH")
    if sorted(config["members"])!=sorted(frozen["members"]):
        raise ContractError("FROZEN_MEMBER_MISMATCH")
    if policy_fingerprint(config)!=frozen["policySha256"]:
        raise ContractError("FROZEN_POLICY_MISMATCH")
    if digest(config)!=frozen["configurationSha256"]:
        raise ContractError("FROZEN_CONFIG_MISMATCH")
    actual={}
    for node in plan["items"]:
        if node["contract"]["sourceRef"]!=plan["scopeSha256"]:
            raise ContractError("FROZEN_TASK_SOURCE_MISMATCH")
        if node["kind"]!="produce":continue
        a=node["artifact"]
        if a in actual: raise ContractError("DUPLICATE_ARTIFACT")
        actual[a]={"type":node["artifactType"],"owner":node["owner"]}
    if actual!=frozen["expectedArtifacts"]:
        raise ContractError("FROZEN_ARTIFACT_CONTRACT_MISMATCH")
    return validate_plan(config,plan)
