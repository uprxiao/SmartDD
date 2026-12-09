def transition(state,event,current_version=1,review_version=1):
    if state=="queued" and event=="start":
        return "running"
    if state=="running" and event=="submit":
        return "waiting_review"
    if state=="waiting_review" and event in ("approve","reject"):
        if review_version!=current_version:
            return state
        return "done" if event=="approve" else "running"
    if state in ("queued","running") and event=="provider_unavailable":
        return "blocked"
    if state=="blocked" and event=="resume_with_config":
        return "queued"
    return state
