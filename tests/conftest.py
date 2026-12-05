import pytest

TRIAL_URL = "s3://em-sandbox-public/fair-mast-ic3/trial2"


@pytest.fixture(scope="session")
def trial():
    from app.store import open_repo

    return open_repo(TRIAL_URL)


@pytest.fixture(scope="session")
def trial_table(trial):
    from app.store import load_shot_table

    return load_shot_table(trial[1])
