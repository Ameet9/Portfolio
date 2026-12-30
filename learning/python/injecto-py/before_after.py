"""The motivating pain, then the fix. Run: python before_after.py"""


class SmtpEmailClient:
    def send(self, to: str, body: str) -> None:
        raise RuntimeError("would really send an email!")


class NotificationServiceHardcoded:
    def __init__(self):
        self.client = SmtpEmailClient()          # can't be swapped: a unit test would send real mail

    def welcome(self, user: str) -> None:
        self.client.send(user, "welcome")


class NotificationService:
    def __init__(self, client: SmtpEmailClient):  # dependency handed in from outside
        self.client = client

    def welcome(self, user: str) -> None:
        self.client.send(user, "welcome")


class FakeEmailClient(SmtpEmailClient):
    def __init__(self):
        self.sent = []

    def send(self, to, body):
        self.sent.append((to, body))


if __name__ == "__main__":
    try:
        NotificationServiceHardcoded().welcome("a@x.com")
    except RuntimeError as e:
        print("hard-coded dependency, cannot test safely ->", e)
    fake = FakeEmailClient()
    NotificationService(fake).welcome("a@x.com")
    print("injected fake ->", fake.sent)
