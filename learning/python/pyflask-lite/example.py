"""Run:  python example.py   then   curl http://127.0.0.1:8000/hello/world"""
from pyflask import App, HTTPError

app = App()
notes: dict[int, str] = {}


@app.route("/hello/<name>")
def hello(req, name):
    return {"hello": name}


@app.route("/notes", methods=("GET", "POST"))
def notes_view(req):
    if req.method == "POST":
        text = (req.json() or {}).get("text")
        if not isinstance(text, str) or not 0 < len(text) <= 200:
            raise HTTPError(422, "text must be 1-200 characters")
        notes[len(notes) + 1] = text
        return {"id": len(notes)}, 201
    return {"notes": notes}


if __name__ == "__main__":
    app.run()
