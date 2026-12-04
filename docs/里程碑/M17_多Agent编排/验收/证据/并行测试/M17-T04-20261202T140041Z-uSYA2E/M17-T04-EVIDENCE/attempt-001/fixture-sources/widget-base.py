import json
class Store:
    def __init__(self,p):
        self.p=p
        self.value=json.loads(p.read_text()) if p.exists() else 0
    def add(self,n):
        if n<0: raise ValueError("negative")
        self.value+=n
        self.p.write_text(json.dumps(self.value))
        return self.value
    def cleanup(self): self.p.unlink(missing_ok=True)
