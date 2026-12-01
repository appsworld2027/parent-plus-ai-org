FROM python:3.14.10-slim
ENV PYTHONDONTWRITEBYTECODE=1 PIP_DISABLE_PIP_VERSION_CHECK=1 PIP_NO_CACHE_DIR=1
RUN python -m pip download --no-deps --only-binary=:all: --dest /tmp free-claude-code==6.19.56 \
 && echo 'aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f  /tmp/free_claude_code-6.19.56-py3-none-any.whl' | sha256sum -c - \
 && python -m pip install --only-binary=:all: /tmp/free_claude_code-6.19.56-py3-none-any.whl \
 && python -m pip freeze | sort > /opt/fcc-dependency-versions.txt \
 && rm /tmp/free_claude_code-6.19.56-py3-none-any.whl
WORKDIR /probe
COPY probe.py /probe/probe.py
COPY controlled.py /probe/controlled.py
USER 65534:65534
ENTRYPOINT ["python","/probe/probe.py"]
